variable "environment" {
  description = "dev, stg or prod"
  type        = string
  validation {
    condition     = contains(["dev", "stg", "prod"], var.environment)
    error_message = "environment must be dev, stg or prod."
  }
}

variable "organization_id" {
  description = "Supabase organization id (from the Supabase dashboard)."
  type        = string
}

variable "database_password" {
  description = "Postgres password for the project. Provided by the pipeline from GitHub Environment secrets."
  type        = string
  sensitive   = true
}

variable "region" {
  description = "Supabase region. EU (Frankfurt) for GDPR."
  type        = string
  default     = "eu-central-1"
}

variable "instance_size" {
  description = "Compute size. null keeps the plan default."
  type        = string
  default     = null
}

variable "site_url" {
  description = "Public web URL of the app for this environment."
  type        = string
}

variable "redirect_urls" {
  description = "Allowed auth redirect URLs (deep links and web callbacks)."
  type        = list(string)
}

variable "google_client_id" {
  type      = string
  default   = ""
  sensitive = true
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "azure_client_id" {
  type      = string
  default   = ""
  sensitive = true
}

variable "azure_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}
