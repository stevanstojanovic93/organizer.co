# Organizer.co repository guidance

Use the matching repository skill when working on one of these flows.

- [Chat](.agents/skills/organizer-chat/SKILL.md) for routes, messages, gestures, receipts and attachments.
- [Notifications and push](.agents/skills/organizer-notifications/SKILL.md) for inbox, badges, event payloads and delivery.
- [Activities and groups](.agents/skills/organizer-activities-groups/SKILL.md) for visibility, joining, roles, forms and covers.
- [Auth and onboarding](.agents/skills/organizer-auth-onboarding/SKILL.md) for sign-in, accounts, invitations and organization access.

For local setup, database changes and releases, see the [operational skills](.claude/skills) and verify environment-specific behavior against the relevant workflow or configuration. Confirm live state separately when the task depends on it.

For changes to app behavior, trace the affected Expo Router route through its hooks. When access is involved, check database permissions against the latest applicable migration in filename order and the closest pgTAP test. Use generated types for the client contract. For UI changes, start with the shared screen components and `@organizer/ui`. Update both `en` and `sr-Latn` when changing user-visible strings. Report the verification actually performed and any affected path that still needs verification.
