terraform {
  required_version = ">= 1.9"

  required_providers {
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.0"
    }
  }

  # Remote state in an S3-compatible bucket (AWS S3, Cloudflare R2, ...). The bucket and
  # credentials are passed by the pipeline with -backend-config; one Terraform
  # workspace per environment (dev, stg, prod).
  backend "s3" {
    key                         = "organizer-co/supabase.tfstate"
    use_lockfile                = true
    skip_region_validation      = true
    skip_credentials_validation = true
    # Needed for Cloudflare R2 (S3-compatible, not AWS).
    skip_requesting_account_id = true
    skip_metadata_api_check    = true
    skip_s3_checksum           = true
    use_path_style             = true
  }
}

provider "supabase" {
  # Read from SUPABASE_ACCESS_TOKEN in the environment.
}
