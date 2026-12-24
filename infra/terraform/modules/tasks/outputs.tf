output "queue_ids" {
  description = "Queue resource IDs keyed by name."
  value       = { for k, q in google_cloud_tasks_queue.this : k => q.id }
}

output "enqueuers" {
  description = "Members that may add tasks. Read by the least-privilege test."
  value       = var.enqueuers
}
