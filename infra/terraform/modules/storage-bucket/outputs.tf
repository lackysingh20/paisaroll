output "name" {
  description = "Bucket name."
  value       = google_storage_bucket.this.name
}

output "protection" {
  description = "What keeps the files private and short-lived. Read by the data-at-rest tests."
  value = {
    delete_after_days = var.delete_after_days
    location          = google_storage_bucket.this.location
    readers           = google_storage_bucket_iam_binding.readers.members
  }
}
