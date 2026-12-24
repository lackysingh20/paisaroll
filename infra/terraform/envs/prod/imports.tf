# The _Default log sink exists in every project; adopt it so the logging
# module can route it to the India log bucket.
import {
  for_each = toset(var.adopt_default_log_sink ? ["_Default"] : [])
  to       = module.logging.google_logging_project_sink.default
  id       = "projects/${var.project_id}/sinks/${each.key}"
}
