output "queue_ids" {
  description = "Queue resource IDs keyed by name."
  value       = { for k, q in google_cloud_tasks_queue.this : k => q.id }
}
