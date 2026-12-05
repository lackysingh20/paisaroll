# One global external Application Load Balancer for every public hostname
# (api., admin.), with Google-managed certificates, a modern TLS policy,
# HTTP->HTTPS redirect and a Cloud Armor policy (OWASP WAF + per-IP limits).
locals {
  host_matchers = { for host, cfg in var.hosts : host => replace(host, ".", "-") }

  # Certificate names must change when the domain list changes.
  cert_suffix = substr(sha256(join(",", sort(keys(var.hosts)))), 0, 8)
}

resource "google_compute_global_address" "this" {
  project = var.project_id
  name    = "${var.name}-ip"
}

resource "google_compute_managed_ssl_certificate" "this" {
  project = var.project_id
  name    = "${var.name}-cert-${local.cert_suffix}"

  managed {
    domains = sort(keys(var.hosts))
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_compute_ssl_policy" "this" {
  project         = var.project_id
  name            = "${var.name}-tls"
  profile         = "MODERN"
  min_tls_version = "TLS_1_2"
}

# ---------- Cloud Armor ----------
resource "google_compute_security_policy" "this" {
  project = var.project_id
  name    = "${var.name}-armor"
  type    = "CLOUD_ARMOR"

  adaptive_protection_config {
    layer_7_ddos_defense_config {
      enable = true
    }
  }

  advanced_options_config {
    log_level = "NORMAL"
  }

  dynamic "rule" {
    for_each = { for i, r in var.waf_rules : r => 1000 + i }
    content {
      priority    = rule.value
      action      = "deny(403)"
      preview     = var.waf_preview
      description = "OWASP CRS: ${rule.key}"
      match {
        expr {
          expression = "evaluatePreconfiguredWaf('${rule.key}', {'sensitivity': 1})"
        }
      }
    }
  }

  # Log4Shell (CVE-2021-44228) and similar canary CVEs, always enforced.
  rule {
    priority    = 999
    action      = "deny(403)"
    description = "OWASP CRS: cve-canary (log4j)"
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('cve-canary')"
      }
    }
  }

  # Tighter per-IP limit on endpoints that cost money or guard accounts (OTP).
  rule {
    priority    = 1900
    action      = "throttle"
    description = "Per-IP limit on sensitive paths"
    match {
      expr {
        expression = join(" || ", [for p in var.sensitive_path_prefixes : "request.path.startsWith('${p}')"])
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = var.sensitive_rate_limit.count
        interval_sec = var.sensitive_rate_limit.interval_sec
      }
    }
  }

  rule {
    priority    = 2000
    action      = "throttle"
    description = "Per-IP general limit"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = var.general_rate_limit.count
        interval_sec = var.general_rate_limit.interval_sec
      }
    }
  }

  rule {
    priority    = 2147483647
    action      = "allow"
    description = "Default allow"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}

# ---------- Backends ----------
resource "google_compute_region_network_endpoint_group" "this" {
  for_each = var.backends

  project               = var.project_id
  name                  = "${var.name}-${each.key}-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"

  cloud_run {
    service = each.value.cloud_run_service
  }
}

resource "google_compute_backend_service" "this" {
  for_each = var.backends

  project               = var.project_id
  name                  = "${var.name}-${each.key}"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  protocol              = "HTTPS"
  security_policy       = google_compute_security_policy.this.id

  backend {
    group = google_compute_region_network_endpoint_group.this[each.key].id
  }

  log_config {
    enable      = true
    sample_rate = 1.0
  }

  dynamic "iap" {
    for_each = each.value.iap ? [1] : []
    content {
      enabled              = true
      oauth2_client_id     = var.iap_oauth2_client_id
      oauth2_client_secret = var.iap_oauth2_client_secret
    }
  }
}

# ---------- Routing ----------
resource "google_compute_url_map" "https" {
  project         = var.project_id
  name            = "${var.name}-https"
  default_service = google_compute_backend_service.this[var.default_backend].id

  dynamic "host_rule" {
    for_each = local.host_matchers
    content {
      hosts        = [host_rule.key]
      path_matcher = host_rule.value
    }
  }

  dynamic "path_matcher" {
    for_each = var.hosts
    content {
      name            = local.host_matchers[path_matcher.key]
      default_service = google_compute_backend_service.this[path_matcher.value.default_backend].id

      dynamic "path_rule" {
        for_each = path_matcher.value.path_rules
        content {
          paths   = [path_rule.key]
          service = google_compute_backend_service.this[path_rule.value].id
        }
      }
    }
  }
}

resource "google_compute_target_https_proxy" "this" {
  project          = var.project_id
  name             = "${var.name}-https"
  url_map          = google_compute_url_map.https.id
  ssl_certificates = [google_compute_managed_ssl_certificate.this.id]
  ssl_policy       = google_compute_ssl_policy.this.id
}

resource "google_compute_global_forwarding_rule" "https" {
  project               = var.project_id
  name                  = "${var.name}-https"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.this.id
  port_range            = "443"
  target                = google_compute_target_https_proxy.this.id
}

resource "google_compute_url_map" "http_redirect" {
  project = var.project_id
  name    = "${var.name}-http-redirect"

  default_url_redirect {
    https_redirect         = true
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}

resource "google_compute_target_http_proxy" "redirect" {
  project = var.project_id
  name    = "${var.name}-http-redirect"
  url_map = google_compute_url_map.http_redirect.id
}

resource "google_compute_global_forwarding_rule" "http" {
  project               = var.project_id
  name                  = "${var.name}-http"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.this.id
  port_range            = "80"
  target                = google_compute_target_http_proxy.redirect.id
}
