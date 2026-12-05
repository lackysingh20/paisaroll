output "load_balancer_ip" {
  description = "Point the A records of every hostname below at this address."
  value       = module.lb.ip_address
}

output "dns_records" {
  description = "DNS records to create at paisaroll.com's DNS host."
  value       = { for k, h in local.hosts : h => "A ${module.lb.ip_address}" }
}

output "nat_egress_ips" {
  description = "Static outbound addresses to give third parties (for example MSG91) for allow-listing."
  value       = module.network.nat_ips
}

output "db_connection_name" {
  description = "Cloud SQL connection name."
  value       = module.db.connection_name
}

output "service_accounts" {
  description = "Runtime service account emails."
  value       = module.iam.emails
}
