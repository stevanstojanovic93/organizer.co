output "project_ref" {
  description = "Supabase project ref, used by the pipeline for `supabase link`."
  value       = supabase_project.this.id
}

output "api_url" {
  description = "Public API URL for EXPO_PUBLIC_SUPABASE_URL."
  value       = "https://${supabase_project.this.id}.supabase.co"
}
