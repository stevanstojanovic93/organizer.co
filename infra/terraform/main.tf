# One Supabase project per environment, created and configured only from here.
# Nobody changes these settings by hand in the dashboard; the nightly drift check
# (.github/workflows/infra-drift.yml) reports any difference.

locals {
  # An adopted project keeps its own name (see var.project_name); otherwise it follows the convention.
  default_name = var.environment == "prod" ? "organizer-co" : "organizer-co-${var.environment}"
  project_name = var.project_name != "" ? var.project_name : local.default_name

  auth_email_subjects = {
    invite           = "You're invited to join organizer.co"
    magic_link       = "Your organizer.co sign-in code"
    confirmation     = "Verify your email for organizer.co"
    recovery         = "Reset your organizer.co password"
    email_change     = "Confirm your organizer.co email change"
    reauthentication = "Your organizer.co verification code"
  }
}

resource "supabase_project" "this" {
  organization_id   = var.organization_id
  name              = local.project_name
  database_password = var.database_password
  region            = var.region
  instance_size     = var.instance_size

  lifecycle {
    # The password is rotated through the dashboard/vault, not by recreating the project.
    ignore_changes  = [database_password]
    prevent_destroy = true
  }
}

resource "supabase_settings" "this" {
  project_ref = supabase_project.this.id

  api = jsonencode({
    db_schema            = "public"
    db_extra_search_path = "public,extensions"
    max_rows             = 1000
  })

  # Keys follow the Supabase Management API auth config. Leaked-password
  # protection can only be configured on Pro plans and above.
  auth = jsonencode(merge(
    {
      site_url                              = var.site_url
      uri_allow_list                        = join(",", var.redirect_urls)
      jwt_exp                               = 3600
      refresh_token_rotation_enabled        = true
      security_refresh_token_reuse_interval = 10
      disable_signup                        = false
      mailer_autoconfirm                    = false
      password_min_length                   = 12
      password_required_characters          = "abcdefghijklmnopqrstuvwxyz:ABCDEFGHIJKLMNOPQRSTUVWXYZ:0123456789"
      mfa_totp_enroll_enabled               = true
      mfa_totp_verify_enabled               = true
      external_email_enabled                = true
      external_google_enabled               = var.google_client_id != ""
      external_google_client_id             = var.google_client_id
      external_google_secret                = var.google_client_secret
      external_azure_enabled                = var.azure_client_id != ""
      external_azure_client_id              = var.azure_client_id
      external_azure_secret                 = var.azure_client_secret
      external_azure_url                    = "https://login.microsoftonline.com/common/v2.0"
    },
    var.configure_leaked_password_protection ? { password_hibp_enabled = true } : {},
    { for name, subject in local.auth_email_subjects : "mailer_subjects_${name}" => subject },
    { for name in keys(local.auth_email_subjects) : "mailer_templates_${name}_content" => file("${path.module}/../../supabase/templates/${name}.html") },
  ))
}
