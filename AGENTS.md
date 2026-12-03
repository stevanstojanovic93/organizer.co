# Organizer.co repository guidance

Use the matching repository skill when working on one of these flows.

- [Chat](.agents/skills/organizer-chat/SKILL.md) for routes, messages, gestures, receipts and attachments.
- [Notifications and push](.agents/skills/organizer-notifications/SKILL.md) for inbox, badges, event payloads and delivery.
- [Activities and groups](.agents/skills/organizer-activities-groups/SKILL.md) for visibility, joining, roles, forms and covers.
- [Auth and onboarding](.agents/skills/organizer-auth-onboarding/SKILL.md) for sign-in, accounts, invitations and organization access.

For local setup, database changes and releases, see the [operational skills](.claude/skills) and verify environment-specific behavior against the relevant workflow or configuration. Confirm live state separately when the task depends on it.

For changes to app behavior, trace the affected Expo Router route through its hooks. When access is involved, check database permissions against the latest applicable migration in filename order and the closest pgTAP test. Use generated types for the client contract. For UI changes, start with the shared screen components and `@organizer/ui`. Update both `en` and `sr-Latn` when changing user-visible strings. Report the verification actually performed and any affected path that still needs verification.

## Buttons

Use the shared `Button` from `@organizer/ui` for actions. Describe a button by its look, theme, size, and content. Use the existing component props below.

| Look | Theme | Button variant |
| --- | --- | --- |
| Filled | Primary | `default` |
| Outlined | Primary | `outline` |
| Filled | Danger | `destructive` |
| Outlined | Danger | `destructiveOutline` |

Primary outlined buttons use the neutral foreground and border tokens. Existing `secondary` and `ghost` buttons serve lower-emphasis actions. Keep those styles for established patterns such as menu controls and icon shortcuts.

| Size | Button size | Height and padding |
| --- | --- | --- |
| Small | `sm` | 36 px nominal, 12 px horizontal padding |
| Medium | `default` | 44 px, 20 px horizontal padding |
| Big | `lg` | 48 px, 32 px horizontal padding |
| Icon only | `icon` | 44 × 44 px |

Use Medium for standard actions, Small for compact controls, and Big when an action needs greater prominence. The shared button keeps a minimum 44 px touch height, including for Small. Use 18 px action icons with these sizes and preserve the shared 8 px icon-to-text gap. Match the icon color to the text color for the selected variant.

- **Text only** uses the action label.
- **Icon only** uses `size="icon"` and a localized accessible name.
- **Text + icon left** puts the icon before the label. Use this for actions such as Add and Publish.
- **Text + icon right** puts the icon after the label. Use this for controls that open a menu or reveal more options.

### Page footer actions

Use `BottomActionBar` for page footers. Delete and Leave use Outlined Danger with a red icon, including when rendered by `ConfirmButton`. Rotate the Leave icon 180°. Chat uses Filled Primary in the center. Edit and Copy use Outlined Primary with `border-foreground/35` for stronger border contrast. Keep both on the right, with Copy immediately to the left of Edit. Use the shared `FloatingAction` for floating creation buttons.

### Navigation menus

Use the shared `NavigationRow` for menu links to other screens. Keep the chevron at the right edge of the row, including when the label wraps.

### Cards

Reuse the existing card pattern for comparable content. For titled list cards, use the shared `Card` with `CardTitle divided` for the divider below the title and `CardRows` for dividers between rows.
