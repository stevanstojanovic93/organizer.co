environment   = "dev"
region        = "eu-west-1"
site_url      = "https://organizer-co--dev.expo.app"
redirect_urls = ["organizer://auth-callback", "https://organizer-co--dev.expo.app/auth-callback", "http://localhost:8081/auth-callback", "organizer://auth-callback**", "https://organizer-co--dev.expo.app/auth-callback**", "http://localhost:8081/auth-callback**"]

configure_leaked_password_protection = false

# Dev uses the existing project created in the dashboard (Ireland), adopted into Terraform state.
project_name         = "organizer.co"
existing_project_ref = "uqcpljxewyzjrcbxauyz"
