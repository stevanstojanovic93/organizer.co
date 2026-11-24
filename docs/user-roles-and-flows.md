# Organizer.co — User Roles and Flows

As of 2026-11-19. Source of truth: `supabase/migrations/20261117000008_rls.sql` (who can read and write what) and `supabase/migrations/20261117000009_rpc.sql` (every state change).

## Overview

A person's rights come from three independent layers: their **organization role**, their **tribe role** in each tribe, and their **activity role** in each activity. The database enforces every rule below (Postgres row-level security plus RPC functions). The app today only has sign-in, an empty home screen and settings, so most flows exist only in the backend so far (see [Built vs. not yet built](#built-vs-not-yet-built)).

| Layer | Roles (highest first) | How you get it |
| --- | --- | --- |
| Organization | owner, admin, moderator, member, guest | Creating the org (owner), email-domain auto-join (member), an invitation (any role except owner), or an admin/owner changing your role |
| Organization status | active, pending, suspended | Only `active` grants anything; `pending` waits for moderator approval when the org requires it |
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
| Remove a reported activity | no | no | yes | yes | yes |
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
| Post an activity for the tribe | yes | yes | yes |
| Accept or decline join requests | no | yes | yes |
| Remove or ban a member | no | members only | anyone except the leader |
| Delete own tribe chat message | yes | yes | yes |
| Remove a reported tribe activity | no | yes | yes |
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

Everyone signs in with an emailed magic link. Which organization they land in depends on their email domain or an invitation.

**Sign-in (all roles)**

1. Enter a work email on the sign-in screen and request the link.
2. Open the email and tap the link. It returns to `/auth-callback`, which swaps the one-time code for a session.
3. With a session, the app opens the home screen. Without one, every app route redirects to sign-in.
4. Sign out from Settings.

**First sign-in creates the account.** A profile is created automatically: the display name comes from the sign-up data or the part of the email before the @, and the language is English unless Serbian was requested.

**Domain auto-join.** If the email domain (e.g. `transperfect.com`) is verified and set to auto-join for an organization:

- The person becomes a **member** with status `active` straight away, or
- status `pending` if the org has `require_member_approval` turned on. A pending person gains access to the organization once a moderator approves them. Rejecting deletes the membership.

**Invitation.** An admin or owner invites an email address with a role (member, moderator, admin or guest; never owner):

1. The system creates a single-use link. Only a hash of the token is stored, and it expires after 7 days.
2. The invitee signs in with that same email and accepts.
3. They become `active` with the invited role. If they were already pending, they become active.
4. Wrong email, expired or already-used link → "invitation is invalid or expired" or "sent to another email address".

**No organization.** Signed-in users without an active organization land on Groups. Users with no memberships can create an organization from Groups or Settings. Creating an organization makes them its owner, and they can then create groups.

**Creating an organization.** Create an organization to become its owner. Add a domain and verify it using the DNS TXT record `organizer-verification=<token>` to enable domain enrollment.

**Profile and membership.** Anyone can edit their own profile (name, avatar, language, time zone, theme, interests) and set their department and office in each org. The office must belong to that org.

## Member flows

Full members post and join without anyone's approval. Guests can browse, chat where they belong and join tribes, but can't post or join activities.

**Which activities a person sees.** They must be an active member of the activity's org, and the activity must not be deleted. Then any one of these is enough:

- they host or co-host it (drafts included);
- it is not a draft and its visibility is `organization`;
- visibility `tribe` and they are an active member of that tribe;
- visibility `invite` and they were invited;
- they already have a participation row (even `left` or `declined`);
- they are an org moderator, admin or owner: sees every non-private activity (drafts included), and a private one only while it has an open report.

**Post an activity.**

1. Choose an activity type: one of the four platform types (pikado, table tennis, food, break) or an approved custom type of the org.
2. Fill in title (2–120 characters), description, schedule, location, capacity and join rules. The type-specific details must match that type's schema.
3. Save as `draft` (only hosts and moderators see it) or `published`. A host can later publish a draft themselves.
4. The poster automatically becomes **main host** and is counted as **going**. An activity chat is created with them in it.

Fields that shape every later case:

| Field | Options | Effect |
| --- | --- | --- |
| Visibility | organization, tribe, invite | Who can see it (above). `tribe` requires a tribe the poster belongs to |
| Schedule | fixed (start time required), flexible, open | `fixed` needs a start; others can be agreed later |
| Location | office, venue, online, tbd | `office` links one of the org's offices |
| Min / max participants | min ≥ 1 (default 2), max optional, max ≥ min | Drives the confirmed and full states |
| Join policy | open, approval, invite | open = instant; approval = host decides; invite = invited people only |
| Waitlist | on (default) / off | When full: waitlist, or refuse joins |
| Join deadline | optional time | No joins after it |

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

Only people who are **going** are in the activity chat and see private details.

An optional note goes with the join. Every host is notified ("joined" or "join request"). Joins lock the activity row, so two people can never take the last spot at once.

**Activity status updates itself** after every join, leave or decision: going ≥ max → `full`; going ≥ min → `confirmed`; otherwise `published`. An explicit end time removes the activity and its private details. An activity with no end time stays available until someone with permission removes it. Scheduled activities show a clock until they start and a green dot while active. Hosts and confirmed participants receive a push reminder about five minutes before the start when push is enabled.

**Leave an activity.** Going, waitlisted or requested → `left`. The earliest waitlisted people are promoted to going until the spots are full again, and each is notified. Leaving also removes them from the activity chat. The main host can't leave.

**Re-joining.** Someone who left or was declined can join again; the same checks apply and they go to the back of any waitlist.

**Chat.** One conversation per tribe and per activity. Members are added and removed automatically: active tribe members, and an activity's hosts plus everyone going (not waitlisted or requested). Members can send messages (max 4,000 characters, max 20 per minute), reply, edit their own messages, and delete their own messages. A deleted message leaves a placeholder. An outgoing message shows **Seen** once another member opens it. New messages notify members who are away from that chat. Opening the chat marks its displayed messages and corresponding notifications as read.

**Food order activities.** Everyone going adds their own order (item, note, price, currency; default RSD), edits and deletes it. Everyone who can see the activity sees all orders. Hosts can delete any order.

**Reporting.** Any active member can report an activity, tribe or user (once each, with a reason), and any chat message in a conversation they belong to. Reporters see their own reports; moderators see all.

**Custom activity type.** A full member proposes a type for their org. It starts `pending` and creates an approval for admins. The proposer is notified when it's approved or rejected.

**Push notifications.** The `send-notification` Edge Function sends native (Expo) and browser pushes when a new notification row is inserted and the recipient has push enabled for that event. Grouped membership events send a push on the initial insert. Later events that update the same row refresh the in-app inbox.

| Events that send a push | Information in the push |
| --- | --- |
| New chat message in a group or activity | Sender, conversation, full message text, and attachment name when present |
| Request to join a group or activity | Group or activity name and requester |
| New member joins a group or new participant joins an activity | Group or activity name and new member or participant |
| Group join request accepted or declined | Group name and decision |
| Activity join request accepted or declined | Activity title and decision |
| Group leadership transferred or a member added directly | Group name and the recipient’s new role or membership |
| New open activity published in a group | Group name, activity title, and how to join |
| Private activity invitation, co-host assignment, or waitlist promotion | Activity title and what changed for the recipient |
| Activity cancelled or removed by a moderator | Activity title and what happened |
| Group archived by a moderator | Group name and what happened |
| Proposed activity type approved or rejected | Proposed type name and decision |
| Activity or group reported | Reported activity or group name and a link to moderation |

Chat text is shortened with an ellipsis only if the serialized push exceeds the provider’s payload limit. The complete message stays available in chat.

## Private activities

A private activity (visibility `invite`) is seen only by the people the host invites, and by the people they invite in turn. Decided 2026-11-20.

| Who | Sees it | Can invite others | Can revoke invites |
| --- | --- | --- | --- |
| Main host, co-hosts | yes | yes | any invite |
| Invited colleague | yes | yes | only the invites they sent |
| Someone who already joined or left it | yes | no (unless invited) | no |
| Org moderator / admin / owner, not invited | only while it has an open report | no | no |
| Anyone else in the org | no | no | no |

**Create a private activity**

1. Post an activity and set visibility to **Private**.
2. Pick colleagues from a checkbox list of all active members of the organization (search, select several at once).
3. Each invited person gets an `activity_invited` notification and sees the activity in their feed.

**Invite more people.** Anyone already invited sees the same checkbox list and can add colleagues; people already invited are skipped. Only active members of the same organization can be invited.

**Joining.** Invited people join like any other activity: capacity, waitlist, approval and deadline rules apply. With join policy `invite`, only invited people can join even if someone else can see the activity (for example a moderator reviewing a report).

**Moderation.** Any participant can report a private activity. While the report is open, org moderators can see it and remove it; once handled, it is private again.

## Host flows

The main host owns the activity's lifecycle; co-hosts help run it but can't cancel, delete or change the host team.

**Decide join requests** (approval policy; host or co-host):

- Accept with a free spot → **going**.
- Accept when full → **waitlisted** (even if the waitlist is turned off).
- Decline → **declined**. The person keeps seeing the activity and can request again.
- No pending request → "no pending request". The requester is notified either way.

**Edit the activity** (host or co-host). Anything except organization, main host and type. Status can't be edited directly, except publishing your own draft. Moving it into a tribe requires being a member of that tribe; changed details are re-checked against the type's schema.

**Invite colleagues** (host or co-host). Pick any active members of the org from a checkbox list (`invite_to_activity`); people already invited are skipped. Hosts can revoke any invite. See [Private activities](#private-activities).

**Private details** (host or co-host). Store things like a home address. Only hosts and people **going** can read them. They are deleted automatically when the activity completes, is cancelled or removed.

**Co-hosts** (main host only). Add any active org member as co-host (they're notified) or remove one. A co-host joins the activity chat automatically and can leave the activity like anyone else.

**Cancel** (main host only). Status becomes `cancelled` with an optional reason. Everyone going, waitlisted or requested is notified. A cancelled or completed activity can't be cancelled again or joined.

**Delete** (main host only, any time). Soft-deletes the activity: it disappears for everyone and the audit log records it. Moderators can also delete it, but only after a report (see moderator flows); the host is then notified.

**Food orders** (host or co-host). Delete any order, e.g. a duplicate.

## Tribe flows

Tribes are interest groups inside an org. Any full member creates one without approval, and its leader decides who gets in.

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

**Roles (leader only).** Promote a member to moderator or demote back to member. Leadership can't be granted this way.

**Transfer leadership (leader only).** The new leader must be an active member. The old leader becomes a moderator. The new leader is notified; the audit log records it.

**Remove or ban.** The leader can remove or ban anyone except themselves. Moderators can remove or ban members only. Remove deletes the membership; ban keeps a `banned` row so they can't rejoin.

**Edit (leader only).** Name, description, cover, join policy, listing, status. Leadership and organization can't be changed by editing.

**Tribe activities.** Any tribe member can post an activity with visibility `tribe`; only tribe members see it. The leader and moderators can remove a tribe activity after it has been reported.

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

Most edge cases are handled; 3 rows below marked **Gap** are behaviours the backend doesn't cover yet and need a product decision.

| Case | What happens today | Status |
| --- | --- | --- |
| Two people take the last spot at the same moment | The activity row is locked during a join; one gets going, the other is waitlisted or refused | Handled |
| Host accepts a request when the activity is full | The person is waitlisted, even if the waitlist is turned off | Handled |
| A going person leaves a full activity | The earliest waitlisted person becomes going and is notified; status drops from full | Handled |
| Joining after the start time | Allowed until the activity is marked completed, unless a join deadline is set | Handled |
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
| Flexible or open schedule with no start time | Never marked completed, so private details are never auto-deleted | **Gap** |
| Member removed from or suspended in the org while hosting activities | Their upcoming activities are cancelled and everyone involved is notified | Handled (2026-11-20) |
| Member removed from or suspended in the org while going to activities | Their spots are freed (waitlist moves up), co-host roles, invites and chat memberships end | Handled (2026-11-20) |
| Tribe with join policy "invite" | The leader or a tribe moderator adds colleagues directly (`add_tribe_members`); they're notified | Handled (2026-11-20) |
| Admin invites someone as admin | Allowed, although admins can't grant the admin role by changing roles | **Gap** (inconsistent) |
| Member status "suspended" | Admins suspend and restore members (owners for admins/owners); a suspended person sees a notice instead of the app | Handled (2026-11-20) |
| Reports about a tribe or a user | Moderators archive a reported tribe; admins suspend a reported person | Handled (2026-11-20) |
| Pending member approvals queue | Pending sign-ups don't create rows in the approvals table, so the moderation screen reads pending memberships directly | Handled (2026-11-20) |
| Domain verified after colleagues already signed up | On verification, existing accounts with that domain join (or wait for approval) | Handled (2026-11-20) |
| Person belongs to several organizations | Profile has an organization switcher; the choice is remembered on the device | Handled (2026-11-20) |

## Built vs. not yet built

Every flow in this document now has a screen. Paid plans are shown but not purchasable yet.

| Flow | Backend | App screen |
| --- | --- | --- |
| Magic-link sign-in, sign-out | Done | Done |
| Bottom navigation: Activities, Tribes, Inbox, Profile | n/a | Done |
| Home feed (happening now, today, this week, later, no date) | Done | Done |
| Post, edit, cancel, delete activity (incl. private with invites, tribe activities) | Done | Done |
| Join, leave, waitlist, host accepts/declines requests | Done | Done |
| Invites ("invite more"), co-hosts, private details | Done | Done |
| Food orders (add, delete, total) | Done | Done |
| Tribes: list, create, edit, join/request, leave, accept/decline, roles, remove/ban, hand over leadership, add members | Done | Done |
| Chat for tribes and activities: send, reply, edit, delete, report; live updates | Done | Done |
| Notifications inbox with unread badge; live updates | Done | Done |
| Report an activity, tribe, person or message | Done | Done |
| Moderation: open reports (handle, dismiss, remove activity, delete message), approve pending members | Done | Done |
| Admin: members and roles, invitations (one-time link), offices, email domains + DNS verification, activity type proposals, audit log | Done | Done |
| Accept an invitation link (`/invite/<token>`) | Done | Done |
| Profile: photo, name, department, office; settings | Done | Done |
| Onboarding: create an organization, waiting for approval, suspended notice | Done | Done |
| Invitation emails (Supabase Auth mailer via `send-invite`) | Done | Done |
| Organization switcher | Done | Done |
| Admin: suspend/restore members; moderators: archive a reported tribe | Done | Done |
| Billing | Plans and subscriptions readable only | Plan view in Administration; buying a plan is not built (no payment provider chosen) |
| Custom activity types: propose (members), add (admins), approve; only on plans with `custom_activity_types` (Pro and up) | Done | Done |

After creating an invitation the admin can email it (Supabase sends either its invite email or a sign-in link) or copy the one-time link.

To try any flow locally, sign in with a demo account (`ana`, `marko`, `jelena`, `nikola`, `milica`, `stefan` @demo.organizer.test) and call the RPC functions, or use Supabase Studio at http://localhost:54323.
