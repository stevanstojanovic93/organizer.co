---
name: organizer-chat
description: Trace or change Organizer.co group and activity chat. Use for chat routes and lists, message send and edit, replies, gestures, attachments, link previews, delivery and read receipts, or conversation dismissal.
---

# Organizer.co chat

## Find the right entry point

- The Chats list is account-wide. The chat route takes `kind` (`tribe` or `activity`) and the **subject** ID. `useConversation(kind, subjectId)` resolves the separate conversation ID that messages, receipts and chat RPCs use. [Chats list](<../../../apps/mobile/src/app/(app)/chats.tsx>) · [Chat route](<../../../apps/mobile/src/app/(app)/chat/[kind]/[id].tsx>) · [Chat hooks](../../../apps/mobile/src/lib/chat.ts)
- Membership is maintained by database triggers for active group members and activity hosts and going participants. Start with `is_conversation_member` and follow later migrations for standalone groups with a null organization. [Chat schema](../../../supabase/migrations/20261117000005_chat.sql) · [Standalone groups](../../../supabase/migrations/20261120231645_standalone_groups.sql)
- For rendering and gestures, start with the memoized message row and shared swipe component. Preserve vertical scrolling, press targets and stable row props while typing. [Message row](../../../apps/mobile/src/components/chat-message-row.tsx) · [Swipe actions](../../../apps/mobile/src/components/swipe-actions.tsx)
- The web app frame follows the visual viewport's page position and height in the root layout. Keep the chat header and composer outside the message list. Native keyboard avoidance resizes the space below the header on iOS and Android. Keep composer menus inside the message area and send focus, draft and new-message scrolling to the message list ref. [Root layout](../../../apps/mobile/src/app/_layout.tsx) · [Chat route](<../../../apps/mobile/src/app/(app)/chat/[kind]/[id].tsx>)

## Keep message and receipt behavior intact

- The message hook loads the latest 200 messages in chronological display order and refetches for focused Realtime changes. A fetch can advance delivery via `acknowledge_chat_delivery`. Reading uses the latest displayed message with `set_chat_view` while the screen is focused and foregrounded. Keep its heartbeat, close ordering and cache invalidation together. The outgoing indicators derive from other members' read and delivery timestamps. [Chat hooks](../../../apps/mobile/src/lib/chat.ts) · [Read and view RPC](../../../supabase/migrations/20261120174114_chat_read_receipts_and_notifications.sql) · [Delivery receipts](../../../supabase/migrations/20261122210750_chat_delivery_receipts.sql)
- Dismissing a conversation sets a per-member timestamp and clears chat notifications only through that point. A later message can bring the chat back. Deleting a message uses `delete_message` and leaves a placeholder, which a user can hide for themselves through `hidden_deleted_messages`. For badge or push work, also read the notifications skill. [Dismissal RPC](../../../supabase/migrations/20261123185614_clear_dismissed_chat_badges.sql) · [Deleted messages](../../../supabase/migrations/20261122133709_hide_deleted_chat_messages.sql)
- Attachment paths use the author, conversation and generated message IDs. Preserve the send flow that uploads a staged object, inserts the message and checks whether the insert landed before cleanup on error. Read attachment and preview logic before changing reply content, edits or media rendering. [Attachment helpers](../../../apps/mobile/src/lib/chat-attachments.ts) · [Storage policies](../../../supabase/migrations/20261122185439_chat_attachments_and_previews.sql) · [Link preview function](../../../supabase/functions/chat-link-preview/index.ts)

## Verify the affected path

Use two accounts to check the sender and recipient, and a nonmember when access changes. For gesture or layout fixes, verify touch scrolling, swipe and long press, reply focus and keyboard transitions on the affected platform. A mobile web keyboard check should exercise both document movement and a resized visual viewport. Verify that scrolling leaves the header and composer in view. For backend behavior, start with the pgTAP case that exercises the changed contract. [Chat and moderation tests](../../../supabase/tests/004_chat_and_moderation.test.sql) · [Attachment tests](../../../supabase/tests/011_chat_attachments.test.sql) · [Receipt tests](../../../supabase/tests/012_chat_delivery_receipts.test.sql)
