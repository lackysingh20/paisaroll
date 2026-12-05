output "network_id" {
  description = "VPC ID."
  value       = google_compute_network.this.id
}

output "serverless_subnet_id" {
  description = "Subnet ID for Cloud Run Direct VPC egress."
  value       = google_compute_subnetwork.serverless.id
}

output "private_services_connection" {
  description = "Private services access connection. Cloud SQL depends on it."
  value       = google_service_networking_connection.private_services.id
}

output "nat_ips" {
  description = "Static egress addresses to give third parties for allow-listing."
  value       = google_compute_address.nat[*].address
}
