variable "project_id" {
  description = "Project for the load balancer."
  type        = string
}

variable "region" {
  description = "Region of the Cloud Run backends."
  type        = string
}

variable "name" {
  description = "Prefix for every load-balancer resource."
  type        = string
}

variable "backends" {
  description = "Cloud Run backends keyed by short name. iap = true puts Identity-Aware Proxy in front."
  type = map(object({
    cloud_run_service = string
    iap               = optional(bool, false)
  }))
}

variable "hosts" {
  description = "Hostnames served, each with a default backend and optional path => backend rules (for example \"/api/*\" = \"admin-api\")."
  type = map(object({
    default_backend = string
    path_rules      = optional(map(string), {})
  }))
}

variable "default_backend" {
  description = "Backend for requests whose Host header matches no hostname."
  type        = string
}

variable "iap_oauth2_client_id" {
  description = "Custom OAuth client for IAP. null = Google-managed client (only accounts inside the Google organisation can sign in)."
  type        = string
  default     = null
}

variable "iap_oauth2_client_secret" {
  description = "Secret of the custom IAP OAuth client; null with the Google-managed client."
  type        = string
  default     = null
  sensitive   = true
}

variable "waf_rules" {
  description = "Cloud Armor preconfigured OWASP rule sets, evaluated at sensitivity 1."
  type        = list(string)
  default = [
    "sqli-v33-stable",
    "xss-v33-stable",
    "lfi-v33-stable",
    "rfi-v33-stable",
    "rce-v33-stable",
    "methodenforcement-v33-stable",
    "scannerdetection-v33-stable",
    "protocolattack-v33-stable",
    "sessionfixation-v33-stable",
  ]
}

variable "waf_preview" {
  description = "Log WAF matches without blocking (use while tuning false positives)."
  type        = bool
  default     = false
}

variable "general_rate_limit" {
  description = "PROPOSED per-IP limit for all paths. Generous because Indian mobile carriers put many users behind one IP (CGNAT)."
  type = object({
    count        = number
    interval_sec = number
  })
  default = {
    count        = 1200
    interval_sec = 60
  }
}

variable "sensitive_path_prefixes" {
  description = "PROPOSED path prefixes that get the tighter per-IP limit; confirm against packages/contracts once published."
  type        = list(string)
  default     = ["/auth/otp/", "/v1/auth/otp/", "/web/privacy/delete"]
}

variable "sensitive_rate_limit" {
  description = "PROPOSED per-IP limit for sensitive paths. Per-phone and per-device limits are enforced by the API itself."
  type = object({
    count        = number
    interval_sec = number
  })
  default = {
    count        = 30
    interval_sec = 60
  }
}
