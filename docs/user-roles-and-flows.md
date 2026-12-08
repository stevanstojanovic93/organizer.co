# Organizer.co — User Roles and Flows

Reviewed against the app routes and database migrations on 2026-11-24. The app calls interest groups **Groups**. The routes and database use `tribe`.

[Permissions](#permission-matrix) · [Onboarding](#onboarding-and-sign-in) · [Activities](#member-flows) · [Chat and Inbox](#chat-and-inbox) · [Private activities](#private-activities) · [Hosting](#host-flows) · [Groups](#tribe-flows) · [Administration](#moderator-admin-and-owner-flows) · [Screen map](#screen-map) · [Local walkthrough](#try-the-flows-locally)

## Overview

Organization, group, and activity memberships grant different permissions. The database enforces access through row-level security and database functions. The [screen map](#screen-map) lists where users perform each flow, and [backend capabilities](#backend-capabilities) lists additional controls.

| Layer | Roles (highest first) | How you get it |
| --- | --- | --- |
| Organization | owner, admin, moderator, member, guest | Creating the org (owner), email-domain auto-join (member), an invitation (any role except owner), or an admin/owner changing your role |
| Organization status | active, pending, suspended | Organization access requires an active membership. A pending membership waits for moderator approval |
| Tribe | leader, moderator, member | Creating the tribe (leader), joining it, or the leader promoting you |
| Tribe status | active, requested, declined, banned | Set by joining, and by leader/moderator decisions |
| Activity | host, co-host, participant | Creating the activity (host), the host adding you (co-host), or joining it |
| Participation status | going, waitlisted, requested, declined, left | Set by joining, leaving, host decisions and waitlist promotion |

Shorthand used in this doc:

- **Full member** = owner, admin, moderator or member. Guests are excluded from posting and joining activities and from creating tribes.
- **Org moderator** = owner, admin or moderator. **Org admin** = owner or admin.
- **Host** = host or co-host, unless the text says "main host".

## Permission matrix

Each organization role includes everything to its left, except where a cell says otherwise. "Reported" means only after someone has filed an open report on that item.

| Action | Guest | Member | Moderator | Admin | Owner |
| --- | --- | --- | --- | --- | --- |
| See org, offices, colleagues' profiles | yes | yes | yes | yes | yes |
| See org-wide activities and listed tribes | yes | yes | yes | yes | yes |
| See drafts and unlisted tribes | no | no | yes | yes | yes |
| See private (invite-only) activities they aren't invited to | no | no | only while reported | only while reported | only while reported |
| Invite colleagues to a private activity they're invited to | yes | yes | yes | yes | yes |
| Join a tribe | yes | yes | yes | yes | yes |
| Create a tribe (becomes leader) | no | yes | yes | yes | yes |
| Post an activity (becomes host) | no | yes | yes | yes | yes |
| Join an activity | no | yes | yes | yes | yes |
| Chat in tribes / activities they belong to | yes | yes | yes | yes | yes |
| Report an activity, tribe, user or message | yes | yes | yes | yes | yes |
| Propose a custom activity type | no | yes | yes | creates directly | creates directly |
| Approve pending members | no | no | yes | yes | yes |
| Handle reports (actioned / dismissed) | no | no | yes | yes | yes |
| Delete a reported message | no | no | yes | yes | yes |
| Remove a reported activity or archive a reported group | no | no | yes | yes | yes |
| Suspend or restore members | no | no | no | guests, members, moderators | other members of any role |
| Invite people by email | no | no | no | yes (any role but owner) | yes (any role but owner) |
| Change roles to member / moderator / guest | no | no | no | yes, but not of admins or owners | yes |
| Grant or change admin / owner | no | no | no | no | yes |
| Remove a member | no | no | no | yes, but not admins or owners | yes |
| Edit org settings, offices, email domains | no | no | no | yes | yes |
| Approve custom activity types | no | no | no | yes | yes |
| Read the audit log | no | no | no | yes | yes |
| Leave the org | yes | yes | yes | yes | only if another owner exists |

Roles inside a tribe or an activity apply on top of the org role:

| Action | Tribe member | Tribe moderator | Tribe leader |
| --- | --- | --- | --- |
| Read and write tribe chat | yes | yes | yes |
| Post an activity for the group (full org members) | yes | yes | yes |
| Accept or decline join requests | no | yes | yes |
| Remove or ban a member | no | members only | anyone except the leader |
| Delete own tribe chat message | yes | yes | yes |
| Promote / demote moderators | no | no | yes |
| Edit tribe details, join policy, listing | no | no | yes |
| Transfer leadership | no | no | yes |

| Action | Participant (going) | Co-host | Main host |
| --- | --- | --- | --- |
| Activity chat | yes | yes | yes |
| See private details (e.g. home address) | yes | yes | yes |
| Add own food order | yes | yes | yes |
| Edit the activity, invite people, write private details | no | yes | yes |
| Accept or decline join requests | no | yes | yes |
| Delete own activity chat message | yes | yes | yes |
| Delete any food order | no | yes | yes |
| Add or remove co-hosts | no | no | yes |
| Cancel or delete the activity | no | no | yes |
| Leave the activity | yes | yes | no (cancel instead) |

## Onboarding and sign-in

1. Choose **Continue with Google** and complete sign-in in your browser, or enter your email and request a sign-in code.
2. For email sign-in, enter the one-time code in the app, or open the email link in the same browser or app context that requested it. The code also works in installed web. The link goes through `/auth-callback`, which establishes the session and resumes the requested app route when present.
3. The default screen is Activities for an active organization member and Groups for a user without one. Groups, Chats, Inbox, Profile, Settings, and invitation acceptance are available without an active organization.
4. Use the account switcher in Profile to add or switch saved email accounts. Sign out from Settings.

**Delete your account.** Open **Settings → Delete account** and confirm. Organizer removes the account, profile, memberships, messages, uploads, and activities you host. Shared groups pass to another member where possible, and groups without a successor are archived. If you are the only active owner of a shared organization, make another active member an owner first. An organization with only your membership is archived. Other people’s content in shared groups stays in place.

**First sign-in creates the account.** A profile is created automatically: the display name comes from the sign-up data or the part of the email before the @, and the language is English unless Serbian was requested.

**Domain auto-join.** A verified auto-join domain enrolls accounts with a matching email domain. Verification also enrolls existing accounts with that domain.

- The person becomes a **member** with status `active` straight away, or
- status `pending` if the org has `require_member_approval` turned on. A pending person gains access to the organization once a moderator approves them. Rejecting deletes the membership.

### Organization invitations

Owners can open **Organization → Members → +** to invite a member. The filled plus button opens the **Invitation** bottom sheet. Enter an email address and select **Send**. Successful delivery closes the sheet and shows a confirmation toast. A delivery error stays in the sheet so the owner can retry. Owners and admins can also invite people through **Profile → Administration → Invitations**, where they can select the role.

| Recipient | Delivery and acceptance |
| --- | --- |
| Confirmed Organizer account | The invitation appears in the recipient’s Inbox. Registered devices with push enabled can also receive “Pozvani ste u organizaciju {name}”. Opening either notification displays a confirmation dialog. Accepting makes the organization available in the organization switcher. |
| New email address | Supabase prepares an unconfirmed account and sends an email with the subject “Pozivnica”. The message names the inviter and organization and uses the inviter’s language for its body and button. Selecting **Prihvati pozivnicu** (English **Accept invitation**) confirms the email, signs the recipient in and accepts the invitation in the same flow. |

Invitations expire after seven days, can be revoked while pending and can be accepted once by the matching email address. A new membership receives the invited role. Reactivating an existing membership preserves its role. Other active memberships remain available in the switcher.

The delivery function checks the sender’s access to the invitation, then calls the service-only `notify_existing_invitee` RPC. Retrying delivery of the same token reuses the existing Inbox notification while it is present. The email callback and the confirmation dialog both use `accept_invitation` to activate membership. [Delivery function](../supabase/functions/send-invite/index.ts) · [Email callback](../apps/mobile/src/app/auth-callback.tsx) · [Database tests](../supabase/tests/032_organization_invitation_delivery.test.sql)

**No organization.** Signed-in users without an active organization land on Groups. Users with no memberships can create an organization from Groups or Settings. Creating an organization makes them its owner on the Free plan, and they can then create groups. Organization names are reserved across the platform after normalizing case and whitespace.

**Creating an organization.** Create an organization to become its owner. Add a domain and verify it using the DNS TXT record `organizer-verification=<token>` to enable domain enrollment.

**Profile and settings.** Edit your display name and photo, and set your department and office in the selected organization. Profile also switches between active organizations and remembers the choice on the device. Settings offers language, appearance, problem reporting when configured, and browser push controls on supported devices.

## Member flows

Full members can publish activities directly and join according to each activity’s policy. Guests can browse, join groups, and chat where they have conversation membership. The Activities feed shows visible open activities for the selected organization and the main host’s own drafts.

**Which activities a person sees.** They must be an active member of the activity's org, and the activity must not be deleted. Then any one of these is enough:

- they host or co-host it (drafts included);
- it is not a draft and its visibility is `organization`;
- visibility `tribe` and they are an active member of that tribe;
- they were explicitly invited to the activity;
- they already have a participation row (even `left` or `declined`);
- they are an org moderator, admin or owner: sees every non-private activity (drafts included), and a private one only while it has an open report.

**Post an activity.**

1. Select **Post an activity** from Activities or start from an organization group to use that group’s visibility.
2. Choose Pikado, Table tennis, Food, Break, Freeform, or an active custom type. The form validates the type-specific fields. Retired types remain available on activities already created with them.
3. Add a title, optional description and cover, start and end times as needed, a location, and participant limits. Choose a join policy and whether to use a waitlist. For a private post, select invitees.
4. Publish. You become the main host, fill the first going spot, and enter the activity chat.

| Field | App behavior |
| --- | --- |
| Visibility | Organization or Private from Activities. Posting from a group uses group visibility |
| Schedule | A start time makes the schedule fixed. Leaving the start blank makes it open. An explicit end time controls expiration |
| Capacity | Minimum of one, with defaults from the chosen type. An optional maximum must be at least the minimum |
| Join policy | Open accepts eligible participants immediately when there is room. Approval sends a request to the hosts. A private post with open joining uses invite-only joining |
| Waitlist | Controls direct joins at capacity. It defaults to on |
| Repeat | Daily, weekly, monthly, or on selected weekdays. Repeating requires a start time and creates four separate activities, including the first |

**Repeat or copy.** A repeat publishes four occurrences, including any invitations, in one transaction. Each occurrence has its own participants and chat. Use **Copy activity** on an activity you host to open a new, prefilled form. Editing affects the selected occurrence. [Occurrence tests](../supabase/tests/013_activity_occurrences_and_covers.test.sql)

**Join an activity.** The checks run in this order and the first failing one wins:

1. Not visible, deleted, or the person is a guest → "activity not found".
2. Status is not published, confirmed or full (draft, cancelled, completed) → "not open for joining".
3. Join deadline passed → "the join deadline has passed".
4. Invite-only and not invited → "this activity is invite-only".
5. Already going, waitlisted or requested → returns the current status, nothing changes.
6. Join policy `approval` → **requested**; the hosts are notified.
7. Free spot (no max, or going < max) → **going**.
8. Full and waitlist on → **waitlisted**, queued by time of joining.
9. Full and waitlist off → "this activity is full".

```mermaid
stateDiagram-v2
    [*] --> requested: approval policy
    [*] --> going: spot free
    [*] --> waitlisted: full, waitlist on
    requested --> going: host accepts, spot free
    requested --> waitlisted: host accepts, full
    requested --> declined: host declines
    waitlisted --> going: a spot frees up
    going --> left: leaves
    waitlisted --> left: leaves
    requested --> left: withdraws
    left --> [*]: can join again
    declined --> [*]: can request again
```

Hosts and people **going** have access to activity chat and private details.

Hosts are notified when someone joins or requests a spot. A new request after a decline triggers another push and reappears in the activity’s Requests list. Hosts use the check and cross icons to decide. While the request is pending, the applicant sees the request status without a bottom action bar. The database locks the activity during a join so simultaneous requests cannot claim the same spot.

**Activity status updates itself** after every join, leave or decision: going ≥ max → `full`; going ≥ min → `confirmed`; otherwise `published`. An explicit end time removes the activity and its private details. An activity with no end time remains open until a host or moderation action closes it. Scheduled activities show a clock until they start and a green dot while active. Hosts and people going receive a reminder about five minutes before the start. Delivery to a device requires push to be enabled.

**Leave an activity.** If you are going or on the waitlist, select Leave and confirm in the dialog to move to `left`. The earliest waitlisted people are promoted to going until the spots are full again, and each is notified. Leaving also removes them from the activity chat. The main host can't leave.

**Re-joining.** Someone who left or was declined can join again; the same checks apply and they go to the back of any waitlist.

**Food order activities.** People going can add and delete their own orders in the app, with an optional note and price in RSD. Everyone who can see the activity sees all orders. Hosts can delete any order.

**Reporting.** Any active member can report an activity, tribe or user (once each, with a reason), and any chat message in a conversation they belong to. Report a person from the chat message menu. Group member, activity participant, and waitlist rows show people without a report action. Reporters see their own reports, and moderators see all.

**Custom activity type.** A full member proposes a type for their org. It starts `pending` and creates an approval for admins. The proposer is notified when it's approved or rejected.

### Browsing and refreshing

- Role chips appear beside names in group and organization member lists, the confirmed activity participants list, and the activity organizer team. Authorized organization owners can open the role picker from the chip.
- Group covers, activity covers, and organization logos reserve their space with a placeholder while the image loads. Uploads share a 2 MB size limit. Larger images are resized and compressed before upload.
- Loading indicators use the current theme’s foreground color or the contrasting text color on a filled button.
- Touch browsers use 16 px text in editing fields to avoid Safari zoom on focus. Scrollable forms keep the focused field above the on-screen keyboard. The chat composer stays below the message list, within the visible screen.

- The **Created by me** filter on Activities, Groups, and Organizations shows items the signed-in user created. In **All**, separate titled sections distinguish creations from joined items. Other activities retain their schedule sections. An organization remains attributed to its creator after ownership is transferred.
- Pull down from the top of the scrollable content to refresh the current list or activity or group details. Native apps use the platform refresh control. Mobile web uses a 64 CSS pixel downward pull.

## Chat and Inbox

- **Chats.** Browse account-wide conversations, or open a chat from its group or activity. Membership follows active group membership, activity hosting, or going status. Tap the conversation title to open its group, activity, or organization.
- **Messages.** Send text and supported attachments, reply to messages, and edit or delete your own messages. Tapping Send returns focus to the composer so you can keep typing. Chat renders previews for supported links. Deleted messages leave placeholders that you can hide for yourself. Use the message menu to report a message or, in an organization chat, its author. The server allows up to 4,000 characters and 20 sends per minute.
- **Receipts.** Outgoing delivery and seen indicators reflect other members’ delivery and read positions. A chat open in the foreground marks messages and corresponding notifications read through the latest loaded message.
- **Dismiss a chat.** Dismissal hides it from your list and clears its chat notifications through the dismissal point. A later message can bring the conversation back.
- **Inbox.** Open or mark notifications read and delete individual or selected entries. Chat notifications drive the Chats badge. Other notifications appear in Inbox. Opening an entry follows its destination when available. When marking a selection as read or deleting it, the loading indicator stays inside the existing button so the actions keep their positions.

**Push notifications.** The `send-notification` Edge Function sends native (Expo) and browser pushes when a new notification row is inserted and the recipient has push enabled for that event. Grouped membership events send a push on the initial insert. Later events that update the same row refresh the in-app inbox. A returning activity applicant also triggers another push.

| Events that send a push | Information in the push |
| --- | --- |
| New chat message in a group or activity | Sender, conversation, full message text, and attachment name when present |
| Request to join a group or activity | Group or activity name and requester |
| Organization invitation for a confirmed account | Organization name and a link to the acceptance dialog |
| New member joins a group or new participant joins an activity | Group or activity name and new member or participant |
| Group join request accepted or declined | Group name and decision |
| Activity join request accepted or declined | Activity title and decision |
| Group leadership transferred or a member added directly | Group name and the recipient’s new role or membership |
| New organization group listed at creation | Group name and a link to the group |
| New activity published in a group, including activities that require host approval | Group name, activity title, and a link to the activity |
| New organization-wide activity published without a group, when the creator selects Notify the organization | Activity title and a link to the activity or the first occurrence of the series |
| Activity invitation, co-host assignment, or waitlist promotion | Activity title and what changed for the recipient |
| Activity invitation accepted or declined | Invitee, activity title, and response, sent to the publisher |
| Activity cancelled, deleted by its host, or removed by a moderator | Activity title and what happened |
| Group archived by its creator | Group name, sent to the other active members |
| Group archived by a moderator | Group name and what happened |
| Proposed activity type approved or rejected | Proposed type name and decision |
| Activity or group reported | Reported activity or group name and a link to moderation |

Chat text is shortened with an ellipsis only if the serialized push exceeds the provider’s payload limit. The complete message stays available in chat. Browser push requires per-account opt-in. Native push requires notification permission in a signed build. Account switching unregisters the outgoing account’s device. [Browser setup](../README.md#browser-push-notifications) · [Native setup](../README.md#native-push)

### Activity publication notifications

Creating an activity or group does not notify its creator about their own action. The creator can still receive notifications for later joins and scheduled activity reminders.

- **Group activity.** Publishing queues a notification for other active group members with active organization membership, including when joining requires approval. An organization-visible activity in a listed group can also notify other active members of the organization.
- **Organization-wide activity without a group.** In the creation form, **Notify the organization** defaults to **No**. Selecting **Yes** queues one announcement for each other active member of that organization. A recurring publication queues one announcement per recipient and links to the first occurrence. Editing the activity does not resend the announcement. With the option off, the activity still appears in the feed for eligible members.
- **Private activity.** The organization-wide option is unavailable. Selected invitees receive an individual invitation with Accept and Decline actions on the activity screen.
- **Delivery.** Publication notifications use the existing inbox and push pipeline. An in-app opt-out for the event suppresses its notification row. A push opt-out suppresses device delivery. Browser and native delivery require a registered endpoint.

## Private activities

Private activity visibility uses invitations, participation history, and the open-report exception for organization moderators. The table applies to a published activity.

| Who | Sees it | Can invite others | Can revoke invites |
| --- | --- | --- | --- |
| Main host, co-hosts | yes | yes | any invite |
| Invited colleague | yes | yes | only the invites they sent |
| Someone who already joined or left it | yes | no (unless invited) | no |
| Org moderator / admin / owner, not invited | only while it has an open report | no | no |
| Anyone else in the org | no | no | no |

**Create a private activity**

1. Post an activity and set visibility to **Private**.
2. Use the searchable picker to select at least one active colleague in the organization.
3. Each invited person gets an `activity_invited` notification and sees the activity in their feed.

**Invite more people.** Anyone already invited sees the same checkbox list and can add colleagues; people already invited are skipped. Only active members of the same organization can be invited.

**Responding.** An invitee opens the activity and selects **Accept** or **Decline**. A host invitation counts as approval. Accepting confirms attendance if there is room and uses the waitlist when enabled. A participant’s invitation still follows any host-approval requirement. The publisher gets one notification for the response. Capacity and deadlines still apply.

**Moderation.** Any participant can report a private activity. While the report is open, org moderators can see it and remove it. Once closed, the normal private visibility rules apply.

## Host flows

The main host owns the activity's lifecycle; co-hosts help run it but can't cancel, delete or change the host team.

**Decide join requests** (approval policy; host or co-host):

- Accept with a free spot → **going**.
- Accept when full → **waitlisted** (even if the waitlist is turned off).
- Decline → **declined**. The person keeps seeing the activity and can request again.
- No pending request → "no pending request". The requester is notified either way.

**Edit the activity** (host or co-host). Update its title, description, cover, times, location, capacity, join policy, waitlist, or type-specific details on the detail screen’s edit form.

**Invite colleagues** (host or co-host). Pick any active members of the org from a checkbox list (`invite_to_activity`); people already invited are skipped. Hosts can revoke any invite. See [Private activities](#private-activities).

**Private details** (host or co-host). Fields marked private by the activity type, such as the address field on an existing Celebration activity, are visible to hosts and people going. The background job purges these details after expiration, cancellation, or deletion.

**Co-hosts** (main host only). Add any active org member as co-host (they're notified) or remove one. A co-host joins the activity chat automatically and can leave the activity like anyone else.

**Delete** (main host only, any time). Soft-deletes the activity and records the action in the audit log. If it was still open, the other hosts, active participants, and invitees who have not declined receive a cancellation notification with the activity title. Moderators can also delete it, but only after a report (see moderator flows); the host is then notified.

**Food orders** (host or co-host). Delete any order, e.g. a duplicate.

## Tribe flows

Open **Groups** to browse **My groups** and **Discover**. The list combines visible groups in the selected organization with active standalone groups. Without an active organization, the list shows only active standalone groups.

**Standalone groups.** The backend supports listed, open groups that signed-in users can join and leave. Active members can see the roster and use chat. Users create organization groups from the app. The four predefined standalone groups (Pikado, Pauza, Hrana, Stoni tenis) were archived, preserving their membership and chat records. That migration series also disabled automatic enrollment for the old TransPerfect pilot. [Standalone group migration](../supabase/migrations/20261120231645_standalone_groups.sql) · [Archival migration](../supabase/migrations/20261121001410_archive_predefined_groups.sql)

### Organization groups

When the creator archives a group, the other active group members receive a notification with the group name.

Creating a listed organization group queues a **New group in your organization** notification for the other active organization members, including when the group requires approval to join. The notification opens the group and follows the recipient’s inbox and push preferences. Unlisted and standalone groups do not send this announcement. Editing an existing group does not send it.


**Create (any full member).** Name (2–60 characters), URL slug unique in the org, description, cover, join policy (open / approval / invite) and listed or unlisted. The creator becomes **leader**, and a tribe chat is created with them in it.

**Who sees a tribe.** Active org members see listed tribes. Unlisted tribes are visible only to their members and to org moderators.

**Join (any active org member, guests included).**

1. Tribe archived, or the person isn't in its org → "tribe not found".
2. Banned → "you cannot join this tribe".
3. Already active or requested → nothing changes.
4. Invite-only → "this tribe is invite-only".
5. Open → **active** right away, and added to the tribe chat.
6. Approval → **requested**, with an optional message (max 500 characters). The leader and moderators are notified.

**Decide requests (leader or tribe moderator).** Accept → active (joins chat). Decline → declined; the person can request again later. The requester is notified.

**Leave (member or moderator).** Removes them and their pending request, and takes them out of the chat. The leader must transfer leadership first.

**Add colleagues.** When creating an invite-only group, choose initial members from the searchable list of active organization members. Publication saves the group and their memberships together. After creation, leaders and group moderators can use **Add members** on the group screen. Both paths grant group and chat access and send an addition notification only to each newly added member. A listed group's creation announcement is a separate notification.

**Roles (leader only).** Promote a member to moderator or demote back to member. Leadership can't be granted this way.

**Transfer leadership (leader only).** The new leader must be an active member. The old leader becomes a moderator. The new leader is notified; the audit log records it.

**Remove or ban.** The leader can remove or ban anyone except themselves. Moderators can remove or ban members only. Remove deletes the membership; ban keeps a `banned` row so they can't rejoin.

**Edit (leader only).** Change the name, description, cover, join policy, or listing. The creator can archive the group from its detail screen, including after transferring leadership.

**Group activities.** A full organization member who joined the group can post from its detail. Members see group activities there and in Activities, subject to [activity visibility](#member-flows).

**Automatic handover.** When the leader leaves or is removed from the org, leadership passes to the longest-serving tribe moderator, then the longest-serving member, who is notified. A tribe with no one left is archived.

## Superowner

The superowner can open **Profile → Platform administration** to manage any active organization's members, roles, invitations, offices, domains, activity types and reports. The platform console also supports permanent deletion of an organization and its dependent database records.

Only a database operator can provision the single platform role in `private.platform_superowner` by Auth user ID. It is independent of organization memberships. The schema starts with no holder, and a normal owner cannot assign it.

## Moderator, admin and owner flows

Moderators never pre-approve content: they act only on reported items and on pending sign-ups. Admins run the org; owners also control who is an admin or owner.

**Org moderator (and above)**

- **Pending members.** Approve → the person becomes active. Reject → the membership is deleted. No pending membership → "no pending membership". Both are audited.
- **Reports queue.** Sees every report in the org. Marks each `actioned` or `dismissed`; reopening isn't allowed. Audited.
- **Reported messages.** Organization moderators can remove a message from the moderation queue while it has an open report. Removal closes its reports and writes an audit entry.
- **Reported activities.** Can delete an activity only while it has an open report. Its reports become actioned, the host is notified, and the audit log records it.
- **Visibility.** Sees every non-private activity (drafts included) and every tribe (unlisted included). A private activity becomes visible to them only while it has an open report.

**Org admin (owner or admin)**

- **Invite** by email with role member, moderator, admin or guest (see Onboarding).
- **Change roles** between member, moderator and guest. Can't touch anyone who is admin or owner, or grant those roles.
- **Remove members** who aren't admin or owner. Removal hands over their tribes, deletes their tribe memberships and org membership, and is audited.
- **Organization settings**: name, logo, settings such as `require_member_approval`.
- **Offices**: add, rename, delete. Deleting an office clears it from members and activities.
- **Email domains**: add (always unverified at first), verify through DNS, remove. Only verified, auto-join domains add people automatically.
- **Activity types**: create custom types directly, edit them, approve or reject members' proposals (proposer notified, audited).
- **Audit log**: read every audited action in the org (append-only; nobody can edit it).
- **Billing**: everyone in the org can see the plan and subscription. Changing the plan has no flow yet (pro and enterprise exist but are inactive).

**Owner only**

- Grant or remove the admin and owner roles; change any role.
- Remove admins and other owners.
- The org always keeps at least one active owner: the last owner can't be demoted ("an organization needs at least one owner") or leave ("transfer ownership before leaving"). Make someone else owner first.

## Edge cases and gaps

These cases describe how the current implementation handles limits and membership changes.

| Case | What happens today | Status |
| --- | --- | --- |
| Two people take the last spot at the same moment | The activity row is locked during a join; one gets going, the other is waitlisted or refused | Handled |
| Host accepts a request when the activity is full | The person is waitlisted, even if the waitlist is turned off | Handled |
| A going person leaves a full activity | The earliest waitlisted person becomes going and is notified; status drops from full | Handled |
| Joining after the start time | Allowed while the activity remains open and its join deadline has yet to pass | Handled |
| Last owner tries to leave or step down | Refused until another owner exists | Handled |
| Tribe leader leaves the tribe | Refused until leadership is transferred | Handled |
| Tribe leader is removed from the org | Leadership passes to the longest-serving moderator, then member; empty tribe is archived | Handled |
| Banned tribe member tries to rejoin | Refused | Handled |
| Message author edits a deleted message | Refused; deleted messages stay as empty tombstones | Handled |
| More than 20 messages a minute | Extra messages are refused | Handled |
| Invitation opened with another email, expired or used | Refused with a clear message | Handled |
| Person who left or was declined | Can still see the activity, and can join or request again | Handled |
| Host changes min or max participants | Status is recalculated and the earliest waitlisted people are promoted | Handled (2026-11-20) |
| Activity never reaches its minimum | Stays published; nothing warns the host or cancels it | **Gap** |
| Activity with no explicit end | The schedule does not expire it. A host can cancel or delete it | By design |
| Member removed from or suspended in the org while hosting activities | Their upcoming activities are cancelled and everyone involved is notified | Handled (2026-11-20) |
| Member removed from or suspended in the org while going to activities | Their spots are freed (waitlist moves up), co-host roles, invites and chat memberships end | Handled (2026-11-20) |
| Tribe with join policy "invite" | The leader or a tribe moderator adds colleagues directly (`add_tribe_members`); they're notified | Handled (2026-11-20) |
| Admin invites someone as admin | A new invitee can become an admin. Only owners can assign the admin role to an existing member through role management | Supported |
| Member status "suspended" | Admins suspend and restore members (owners for admins/owners); a suspended person sees a notice instead of the app | Handled (2026-11-20) |
| Reports about a tribe or a user | Moderators archive a reported tribe; admins suspend a reported person | Handled (2026-11-20) |
| Pending member approvals queue | Pending sign-ups don't create rows in the approvals table, so the moderation screen reads pending memberships directly | Handled (2026-11-20) |
| Domain verified after colleagues already signed up | On verification, existing accounts with that domain join (or wait for approval) | Handled (2026-11-20) |
| Person belongs to several organizations | Profile has an organization switcher; the choice is remembered on the device | Handled (2026-11-20) |

## Screen map

Routes follow the [Expo Router tree](../apps/mobile/src/app).

| Entry point | Flows |
| --- | --- |
| Sign-in, `/auth-callback`, `/invite/<token>` | Google OAuth, email code or magic link, session and return route, invitation acceptance |
| Activities, `/activities/new`, `/activities/<id>`, `/activities/<id>/edit`, `/activities/<id>/copy` | Browse, publish, repeat, copy, edit, join, waitlist, leave, accept or decline requests, invite, manage co-hosts, order food, delete, report |
| `/activity-types/propose` | Propose a custom type or publish it directly as an admin from the plan-enabled picker |
| Groups, `/tribes/new`, `/tribes/<id>` | Create an organization when eligible, discover groups, create and manage an organization group, join or request access, transfer leadership, archive a group as creator |
| Chats, `/chat/<kind>/<id>` | Browse and dismiss conversations, send, reply, edit, delete, attach, report, check delivery and read receipts |
| Inbox, `/notifications` | Follow notification destinations, mark read, select and delete |
| Profile and Settings | Edit profile, switch organization, add or switch accounts, change language, appearance and browser notifications, report an app problem, sign out |
| Profile → Moderation | Approve or reject membership, resolve reports, remove reported activity or message, archive a reported group, suspend an eligible reported person as an admin |
| Profile → Administration | Manage members, invitations, offices, domains, activity type proposals, audit entries, and view the current plan |
| Profile → Platform administration | Superowner management for any active organization, including organization deletion |

## Backend capabilities

The database supports draft creation and publishing, flexible schedules, join deadlines and join notes, activity invite revocation, and cancellation with an optional reason. Cancellation notifies participants who are going, waitlisted, or awaiting approval. The activity forms expose the controls described under [Member flows](#member-flows) and [Host flows](#host-flows).

The database also supports editing your own food orders, editing organization settings and existing offices or custom types, and leaving an organization. Profile and notification tables store additional settings, including time zone, interests, and per-event delivery preferences. The app provides the controls listed in the [screen map](#screen-map). Administration shows paid plan features. Checkout and plan changes are unavailable.

## Try the flows locally

Follow the [README’s local setup](../README.md#local-development). The seed creates demo sign-in accounts. Create an organization as one demo user, then invite the others to assign the roles you need. Local sign-in emails arrive in Mailpit at `http://localhost:54324`.

1. As owner, use **Members → +** to invite a confirmed account in another organization. Check the success toast, open the notification as the recipient, accept and switch between both organizations. Repeat with a fresh email address. Open the invitation from Mailpit in a signed-out browser and verify the inviter, organization, button, resulting session and active membership.
2. Create an open group and an approval-required group. As the member, join the first and request the second. As leader, accept the request and open group chat from both sessions.
3. Publish an activity with room for the host and one participant. Join with a second user, waitlist a third, and have the second leave. Check that the third is promoted and can enter the chat.
4. Publish a private activity with one invitee. Check visibility with another colleague, then have the invitee invite them. Check the newly invited colleague’s Inbox.
5. Send a chat message while the recipient is away from the conversation. Check the Chats badge, open the chat, and verify that the badge clears and the sender receives a read receipt. For browser delivery, follow the [push setup](../README.md#browser-push-notifications).
6. Report an activity, group, person, or message from a member session. Review it in Moderation with the appropriate role. Check the audit log after a recorded action.

Relevant suites cover [tenant isolation](../supabase/tests/002_tenant_isolation.test.sql), [activities and capacity](../supabase/tests/003_tribes_and_activities.test.sql), [chat and moderation](../supabase/tests/004_chat_and_moderation.test.sql), [private activities](../supabase/tests/005_private_activities.test.sql), [standalone groups](../supabase/tests/009_standalone_groups.test.sql), [receipts](../supabase/tests/012_chat_delivery_receipts.test.sql), [activity expiration and reminders](../supabase/tests/014_activity_expiration_and_reminders.test.sql), and [platform administration](../supabase/tests/015_platform_superowner.test.sql).
