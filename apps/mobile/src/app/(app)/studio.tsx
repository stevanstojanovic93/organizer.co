import { useQueryClient } from '@tanstack/react-query';
import { studioRemovalDetails } from '@/lib/studio';
import { formatWholeAmount } from "@/lib/format";
import { UserAvatar } from "@/components/user-avatar";
import { TimePicker } from "@/components/time-picker";
import { Dialog } from "@/components/dialog";
import { AnchoredMenu } from "@/components/anchored-menu";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CalendarDays,
  CheckCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  TriangleAlert,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  UserRoundPen,
  UserRoundPlus,
  X,
} from "lucide-react-native";
import { BottomNav } from "@/components/bottom-nav";
import { ReadOnlyField } from "@/components/read-only-field";
import i18nInstance from "@/lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PanResponder, Pressable, ScrollView, View } from "react-native";
import {
  router,
  useLocalSearchParams,
  useNavigation,
  usePathname,
  usePreventRemove,
} from "expo-router";
import { ConfirmButton, ConfirmDialog } from "@/components/confirm-button";
import * as Linking from "expo-linking";
import { randomUUID } from "@/lib/random-uuid";
import { Calendar, LocaleConfig } from "react-native-calendars";
import { useTranslation } from "react-i18next";
import type { Json } from "@organizer/schemas";
import {
  Button,
  Card,
  CardHeader,
  CardRows,
  CardTitle,
  Input,
  Text,
  palette,
} from "@organizer/ui";
import { NavigationRow } from "@/components/navigation-card";
import { Screen } from "@/components/screen";
import { StudioRepeatOffer } from "@/components/studio-repeat-offer";
import { StudioTrainingHistory } from "@/components/studio-training-history";
import { HeaderAccountActions } from "@/components/profile-link";
import { SubHeader } from "@/components/main-screen";
import { ChoiceDropdown } from "@/components/choice-dropdown";
import { LoadingScreen } from "@/components/loading-screen";
import { useMyOrg } from "@/lib/org";
import { useSendInviteEmail } from "@/lib/admin";
import {
  studioDate,
  useStudio,
  type Client,
  type Session,
  type Studio,
} from "@/lib/studio";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/providers/theme-provider";

function capitalize(value: string, locale: string) {
  return value.charAt(0).toLocaleUpperCase(locale) + value.slice(1);
}

function syncCalendarLocale(locale: string) {
  LocaleConfig.locales[locale] = {
    monthNames: Array.from({ length: 12 }, (_, i) =>
      capitalize(
        new Date(2024, i, 1).toLocaleDateString(locale, { month: "long" }),
        locale,
      ),
    ),
    monthNamesShort: Array.from({ length: 12 }, (_, i) =>
      capitalize(
        new Date(2024, i, 1).toLocaleDateString(locale, { month: "short" }),
        locale,
      ),
    ),
    dayNames: Array.from({ length: 7 }, (_, i) =>
      new Date(2024, 0, 7 + i).toLocaleDateString(locale, { weekday: "long" }),
    ),
    dayNamesShort: Array.from({ length: 7 }, (_, i) =>
      new Date(2024, 0, 7 + i).toLocaleDateString(locale, { weekday: "short" }),
    ),
    today: i18nInstance.t("settings:studio.today", { lng: locale }),
  };
  LocaleConfig.defaultLocale = locale;
}
i18nInstance.on("languageChanged", syncCalendarLocale);
syncCalendarLocale(i18nInstance.language || "en");

const today = () => studioDate(new Date());
const mint = "#A8DBC6";
const tangerine = "#FFAB72";
function trainingColor(localTime: string) {
  return localTime < "12:00" ? mint : tangerine;
}

function addDays(day: string, offset: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
const calendarDateAreaHeight = 34;
const studioSessionMinutes = 60;
function defaultRenewalDate(paid: string, credits: number) {
  const weekday = new Date(paid + "T12:00:00Z").getUTCDay();
  const daysToFriday = (5 - weekday + 7) % 7;
  const daysToMonday = (1 - weekday + 7) % 7;
  return addDays(paid, credits === 1 ? daysToFriday : daysToMonday + 25);
}
function useStudioPlanner() {
  const [booking, setBooking] = useState(false);
  const [scheduleSheet, setScheduleSheet] = useState(false);
  const [dateSelection, setDateSelection] = useState(false);
  const [trialName, setTrialName] = useState<string>();
  const [moving, setMoving] = useState("");
  const [dates, setDates] = useState<string[]>([]);
  const [eventNote, setEventNote] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [weekdays, setWeekdays] = useState<number[]>([]);

  function toggle() {
    setBooking((open) => !open);
    setScheduleSheet(false);
    setDateSelection(false);
    setTrialName(undefined);
    setMoving("");
    setDates([]);
    setEventNote("");
    setStartDate(today());
    setWeekdays([]);
  }

  return {
    booking,
    setBooking,
    scheduleSheet,
    setScheduleSheet,
    dateSelection,
    setDateSelection,
    trialName,
    setTrialName,
    moving,
    setMoving,
    dates,
    setDates,
    eventNote,
    setEventNote,
    startDate,
    setStartDate,
    weekdays,
    setWeekdays,
    toggle,
  };
}

function studioClientName(client: Client, inactiveLabel: string) {
  return client.account_deleted ? `${client.name} · ${inactiveLabel}` : client.name;
}

type StudioToast =
  "saved" | "inviteSent" | "outside" | "full" | "chatRequiresAccount";

export default function StudioScreen() {
  const pathname = usePathname();
  const planner = useStudioPlanner();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [confirmUpcoming, setConfirmUpcoming] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const navigation = useNavigation();
  const discardNavigation = useRef<(() => void) | undefined>(undefined);
  const [draftVersion, setDraftVersion] = useState(0);
  // Resume navigation after the discarded draft and removal guard have reset.
  useEffect(() => {
    const leave = discardNavigation.current;
    discardNavigation.current = undefined;
    leave?.();
  }, [draftVersion]);
  function finishEditing() {
    setDiscardOpen(false);
    setDirty(false);
    setEditing(false);
  }
  function leaveEditing() {
    if (savingEdit) return;
    if (dirty) setDiscardOpen(true);
    else finishEditing();
  }

  const [toast, setToast] = useState<{ kind: StudioToast }>();
  const { bottom } = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const [pendingAction, setPendingAction] = useState(false);
  usePreventRemove((editing || dirty) && !pendingAction, ({ data }) => {
    if (editing) {
      leaveEditing();
      return;
    }
    if (savingEdit) return;
    discardNavigation.current = () => navigation.dispatch(data.action);
    setDiscardOpen(true);
  });
  const [actionFailed, setActionFailed] = useState(false);
  const informationalToast = toast?.kind === "chatRequiresAccount";
  const successToast = toast?.kind === "saved" || toast?.kind === "inviteSent";
  const { scheme } = useTheme();
  const current = useMyOrg();
  const params = useLocalSearchParams<{
    org?: string;
    memberId?: string;
    section?: string;
    amount?: string;
    credits?: string;
    paymentId?: string;
    repeatPackage?: string;
  }>();
  const org = params.org ?? current.data?.id;
  const query = useStudio(org);
  const cache = useQueryClient();
  const { t } = useTranslation("settings");
  if (current.isLoading || query.isLoading) return <LoadingScreen />;
  const creatingMember = pathname === "/studio/members/new";
  const listPage =
    pathname === "/studio/members" ||
    (pathname === "/studio" &&
      params.section === "members" &&
      query.data?.manager);
  const viewedPayment = query.data?.packages.find(
    (p) => p.id === params.paymentId,
  );
  const member = query.data?.manager
    ? query.data.clients.find(
        (c) => c.id === (viewedPayment?.client ?? params.memberId) && !c.archived,
      )
    : undefined;
  const recordingPayment = pathname.endsWith("/payments/new");
  const viewingPayment = pathname.startsWith("/studio/payments/");
  const paymentPage = recordingPayment || viewingPayment;
  const showBottomNav = query.data?.manager && !paymentPage && !creatingMember;
  const paymentCredits = [1, 8, 12].find(
    (size) => String(size) === params.credits,
  );
  const membersPage = pathname.startsWith("/studio/members");
  const showPlanner =
    query.data?.manager &&
    !membersPage &&
    !paymentPage &&
    params.section !== "members";
  const removal = member && query.data ? studioRemovalDetails(query.data, member.id, now) : undefined;
  const needsRemovalConfirmation = !!(removal?.upcoming || removal?.paid.length);
  const removalMessage = [
    t("studio.confirmDeleteMember"),
    removal?.upcoming ? t("studio.removalBooked", { count: removal.upcoming }) : "",
    ...(removal?.paid.map((pack) => t("studio.removalPaid", pack)) ?? []),
  ].filter(Boolean).join("\n");
  async function memberAction(action: "chat" | "delete" | "delete_confirmed") {
    if (!org || !member || pendingAction) return;
    if (action === "chat" && !member.linked) {
      setToast({ kind: "chatRequiresAccount" });
      return;
    }
    setPendingAction(true);
    setActionFailed(false);
    try {
      const { data, error } = await supabase.rpc("studio_member_action", {
        p_org: org,
        p_client: member.id,
        p_action: action,
      });
      if (error?.message === "studio member has upcoming sessions") {
        await query.refetch();
        setConfirmUpcoming(true);
        return;
      }
      if (error) throw error;
      if (action !== "chat") {
        await Promise.all([query.refetch(), cache.invalidateQueries({ queryKey: ["admin-members", org] }), cache.invalidateQueries({ queryKey: ["invitations", org] })]);
        router.replace({ pathname: "/studio/members", params: { org } });
      } else {
        router.push({
          pathname: "/(app)/chat/[kind]/[id]",
          params: { kind: "studio_direct", id: data },
        });
      }
    } catch {
      setActionFailed(true);
    } finally {
      setPendingAction(false);
    }
  }
  async function deletePayment() {
    if (!org || !member || !viewedPayment || pendingAction) return;
    setPendingAction(true);
    setActionFailed(false);
    try {
      const { error } = await supabase.rpc("delete_studio_payment", {
        p_org: org,
        p_payment: viewedPayment.id,
      });
      if (error) throw error;
      await query.refetch();
      router.replace({
        pathname: "/studio/members/[memberId]",
        params: { org, memberId: member.id },
      });
    } catch {
      setActionFailed(true);
    } finally {
      setPendingAction(false);
    }
  }
  const bookingActionsOnLeft =
    showPlanner &&
    planner.booking &&
    planner.dateSelection &&
    !planner.moving &&
    planner.trialName === undefined;
  const BookingFormIcon =
    planner.moving || planner.trialName !== undefined
      ? CalendarDays
      : bookingActionsOnLeft
        ? UserRoundPen
        : UserRoundPlus;
  const closeBookingAction = planner.booking && (bookingActionsOnLeft || !planner.scheduleSheet) && (
    <Button
      size="icon"
      variant="default"
      aria-label={t("common:actions.close")}
      onPress={planner.toggle}
    >
      <X
        size={18}
        color={palette[scheme].primaryForeground}
        aria-hidden
      />
    </Button>
  );
  const bookingFormAction = (
    <Button
      size="icon"
      variant="default"
      aria-label={t(
        planner.booking
          ? planner.moving
            ? "studio.move"
            : planner.trialName !== undefined
              ? "studio.planTrial"
              : bookingActionsOnLeft
                ? "studio.changeSelectedMember"
                : "studio.chooseMember"
          : "studio.chooseMember",
      )}
      onPress={() => {
        if (!planner.booking) planner.toggle();
        planner.setScheduleSheet(true);
      }}
    >
      <BookingFormIcon
        size={18}
        color={palette[scheme].primaryForeground}
        aria-hidden
      />
    </Button>
  );
  const renderScreen = (
    children: ReactNode,
    saveAction?: ReactNode,
    saving = false,
    fitMonth = false,
  ) => (
    <View className="min-h-0 flex-1">
      <Screen
        scroll={!fitMonth}
        className={fitMonth ? "min-h-0 flex-1 gap-0 pb-3 pt-3" : undefined}
        hideWebScrollIndicator={pathname === "/studio"}
        footer={
          showBottomNav ? (
            <BottomNav
              onNavigate={(navigate) => {
                if (savingEdit || pendingAction) return;
                if (member && dirty) {
                  discardNavigation.current = navigate;
                  setDiscardOpen(true);
                } else {
                  navigate();
                }
              }}
            />
          ) : undefined
        }
        header={
          <SubHeader
            className={
              listPage || pathname === "/studio" ? "pl-5 sm:pl-6" : undefined
            }
            title={
              creatingMember
                ? t("studio.newClient")
                : viewingPayment
                  ? t("studio.recordedPayment")
                  : recordingPayment
                    ? t("studio.record")
                    : (member ? studioClientName(member, t("studio.accountInactive")) : undefined) ??
                      (membersPage ? t("studio.memberList") : showPlanner ? undefined : "SLAWKA")
            }
            startAction={
              bookingActionsOnLeft ? (
                <View className="flex-row items-center gap-2">
                  {closeBookingAction}
                  {saveAction}
                </View>
              ) : undefined
            }
            showBack={pathname !== "/studio" && pathname !== "/studio/members"}
            showProfile={
              !editing &&
              !paymentPage &&
              !listPage &&
              !membersPage &&
              !showPlanner
            }
            actions={
              listPage && query.data?.manager ? (
                <HeaderAccountActions
                  leadingAction={
                    <Button
                      size="icon"
                      variant="default"
                      aria-label={t("studio.newClient")}
                      onPress={() =>
                        router.push({
                          pathname: "/studio/members/new",
                          params: { org },
                        })
                      }
                    >
                      <Plus
                        size={18}
                        color={palette[scheme].primaryForeground}
                        aria-hidden
                      />
                    </Button>
                  }
                />
              ) : viewingPayment &&
                !editing &&
                member &&
                viewedPayment &&
                query.data?.manager ? (
                <View className="flex-row items-center gap-2">
                  <ConfirmButton
                    triggerIconLabel={t("studio.deletePayment")}
                    message={t("studio.confirmDeletePayment")}
                    loading={pendingAction}
                    onConfirm={() => void deletePayment()}
                  >
                    <Trash2 size={18} color={palette[scheme].destructive} aria-hidden />
                  </ConfirmButton>
                  <Button
                    size="icon"
                    aria-label={t("common:actions.edit")}
                    variant="default"
                    disabled={pendingAction}
                    onPress={() => setEditing(true)}
                  >
                    <Pencil
                      size={18}
                      color={palette[scheme].primaryForeground}
                      aria-hidden
                    />
                  </Button>
                </View>
              ) : recordingPayment || (viewingPayment && editing) ? (
                saveAction
              ) : paymentPage ? undefined : showPlanner ? (
                <HeaderAccountActions
                  leadingAction={
                    <>
                      {!bookingActionsOnLeft && closeBookingAction}
                      {bookingFormAction}
                      {!bookingActionsOnLeft &&
                        planner.dateSelection &&
                        !planner.scheduleSheet &&
                        saveAction}
                    </>
                  }
                />
              ) : (
                member && (
                  <View className="flex-row items-center gap-2">
                    {saveAction}
                    <ConfirmButton
                      variant="destructiveOutline"
                      triggerIconLabel={t("common:actions.delete")}
                      disabled={pendingAction || saving}
                      message={removalMessage}
                      onConfirm={() =>
                        void memberAction(
                          needsRemovalConfirmation ? "delete_confirmed" : "delete",
                        )
                      }
                    >
                      <Trash2
                        size={18}
                        color={palette[scheme].destructive}
                        aria-hidden
                      />
                    </ConfirmButton>
                    <Button
                      size="icon"
                      variant="default"
                      aria-label={t("common:orgs.chat")}
                      loading={pendingAction}
                      disabled={saving}
                      onPress={() => void memberAction("chat")}
                    >
                      <MessageCircle
                        size={18}
                        color={palette[scheme].primaryForeground}
                        aria-hidden
                      />
                    </Button>
                  </View>
                )
              )
            }
            onBack={editing ? leaveEditing : undefined}
            fallback={
              creatingMember
                ? { pathname: "/studio/members", params: { org } }
                : paymentPage && params.memberId
                  ? {
                      pathname: "/studio/members/[memberId]",
                      params: { org, memberId: params.memberId },
                    }
                  : params.memberId
                    ? { pathname: "/studio/members", params: { org } }
                    : viewingPayment
                      ? {
                          pathname: "/studio",
                          params: { org, section: "members" },
                        }
                      : "/profile"
            }
          />
        }
      >
        {actionFailed && <Text role="alert">{t("studio.failed")}</Text>}
        {children}
      </Screen>
      {discardOpen && (
        <ConfirmDialog
          message={t(
            editing
              ? "studio.confirmDiscardMember"
              : "studio.confirmLeaveMember",
          )}
          cancelLabel={t("common:no")}
          confirmLabel={t("common:yes")}
          variant="default"
          onCancel={() => {
            discardNavigation.current = undefined;
            setDiscardOpen(false);
          }}
          onConfirm={() => {
            finishEditing();
            if (discardNavigation.current) {
              setDraftVersion((version) => version + 1);
            }
          }}
        />
      )}
      {confirmUpcoming && (
        <ConfirmDialog
          message={removalMessage}
          onCancel={() => setConfirmUpcoming(false)}
          onConfirm={() => {
            setConfirmUpcoming(false);
            void memberAction("delete_confirmed");
          }}
        />
      )}
      {toast && (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          className={`absolute right-4 z-20 max-w-[90%] flex-row items-center gap-2 rounded-xl border px-4 py-3 shadow-lg ${informationalToast ? "border-zinc-200 bg-white" : "border-green-900 bg-green-800"}`}
          style={{
            bottom:
              bottom +
              (informationalToast
                ? 76
                : showBottomNav
                  ? 100
                  : 16),
          }}
        >
          {informationalToast ? (
            <TriangleAlert size={18} color="#000000" aria-hidden />
          ) : successToast ? (
            <Check size={18} color="#FFFFFF" aria-hidden />
          ) : (
            <CircleAlert size={18} color="#FFFFFF" aria-hidden />
          )}
          <Text
            role={informationalToast || successToast ? "status" : "alert"}
            wrapLongWords
            className={
              informationalToast
                ? "shrink font-semibold text-black"
                : "shrink font-semibold text-white"
            }
          >
            {t(`studio.${toast.kind}`)}
          </Text>
        </View>
      )}
    </View>
  );
  return org &&
    query.data &&
    (!membersPage || query.data.manager) &&
    (!params.memberId || member) &&
    (!recordingPayment || member) ? (
    <Workspace
      key={JSON.stringify([member?.id ?? org, pathname, editing, draftVersion])}
      editing={editing}
      onDirty={setDirty}
      onSavingEdit={setSavingEdit}
      onMemberSaved={finishEditing}
      renderScreen={renderScreen}
      planner={planner}
      now={now}
      member={member}
      paymentPrice={recordingPayment ? params.amount : undefined}
      paymentCredits={paymentCredits}
      viewedPaymentId={params.paymentId}
      repeatPackage={params.repeatPackage}
      initialTab={
        creatingMember
          ? "newMember"
          : viewingPayment
            ? editing
              ? "payment"
              : "paymentDetails"
            : recordingPayment
              ? "payment"
              : membersPage || params.section === "members"
                ? "members"
                : "calendar"
      }
      org={org}
      studio={query.data}
      refresh={query.refetch}
      onToast={(kind) => setToast({ kind })}
    />
  ) : (
    renderScreen(<Text>{t("studio.unavailable")}</Text>)
  );
}
function formatStudioDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function StudioDateField({
  label,
  value,
  onChange,
  minDate,
}: {
  label: string;
  value: string;
  onChange: (date: string) => void;
  minDate?: string;
}) {
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const displayDate = formatStudioDate(value);
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <AnchoredMenu
        maxHeight={380}
        renderTrigger={({ open, onPress }) => (
          <Button
            variant="outline"
            aria-label={`${label}, ${displayDate}`}
            aria-expanded={open}
            contentClassName="flex-1 justify-between"
            onPress={onPress}
          >
            <Text>{displayDate}</Text>
            <CalendarDays size={18} color={colors.foreground} aria-hidden />
          </Button>
        )}
      >
        {(close) => (
          <Calendar
            current={value}
            minDate={minDate}
            disableAllTouchEventsForDisabledDays={!!minDate}
            firstDay={1}
            markedDates={
              !minDate || value >= minDate
                ? { [value]: { selected: true } }
                : undefined
            }
            theme={{
              calendarBackground: colors.card,
              dayTextColor: colors.foreground,
              textDisabledColor: colors.mutedForeground,
              monthTextColor: colors.foreground,
              arrowColor: colors.foreground,
              selectedDayBackgroundColor: colors.primary,
              selectedDayTextColor: colors.primaryForeground,
            }}
            onDayPress={({ dateString }) => {
              if (minDate && dateString < minDate) return;
              onChange(dateString);
              close();
            }}
          />
        )}
      </AnchoredMenu>
    </View>
  );
}

function Workspace({
  org,
  studio,
  refresh,
  onToast,
  paymentPrice,
  paymentCredits,
  viewedPaymentId,
  repeatPackage,
  renderScreen,
  member,
  initialTab,
  editing,
  onDirty,
  onSavingEdit,
  onMemberSaved,
  planner,
  now,
}: {
  org: string;
  member?: Client;
  paymentPrice?: string;
  paymentCredits?: number;
  viewedPaymentId?: string;
  repeatPackage?: string;
  renderScreen: (
    children: ReactNode,
    saveAction?: ReactNode,
    saving?: boolean,
    fitMonth?: boolean,
  ) => ReactNode;
  initialTab: string;
  editing: boolean;
  onDirty: (dirty: boolean) => void;
  onSavingEdit: (saving: boolean) => void;
  onMemberSaved: () => void;
  planner: ReturnType<typeof useStudioPlanner>;
  now: number;
  studio: Studio;
  refresh: () => Promise<unknown>;
  onToast: (kind: StudioToast) => void;
}) {
  const { t, i18n } = useTranslation("settings");
  const label = (key: string) => t("studio." + key);
  const clientName = (client: Client) => studioClientName(client, label("accountInactive"));
  const formatAmount = (amount: number) => formatWholeAmount(amount, "RSD");
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const tab = initialTab;
  const [client, setClient] = useState(member?.id ?? "");
  const [name, setName] = useState(member?.name ?? ""),
    [phone, setPhone] = useState(member?.phone ?? ""),
    [note, setNote] = useState(member?.note ?? "");
  const [email, setEmail] = useState("");
  const memberPrices = studio.prices.filter(
    (item) => item.client === member?.id,
  );
  const packageCredits =
    member?.package_credits ??
    (memberPrices.length === 1 ? memberPrices[0]?.credits : undefined) ??
    studio.packages.find((item) => item.client === member?.id)?.credits;
  const agreedPrice = (size: number) =>
    memberPrices.find((item) => item.credits === size)?.price;
  const standardPrice = (size: number) =>
    (({ 1: 1800, 8: 11000, 12: 13000 })[size as 1 | 8 | 12] *
      (100 - studio.discount)) /
    100;
  const packagePrice = (size: number) =>
    agreedPrice(size) ?? standardPrice(size);
  const existingPayment = studio.packages.find((p) => p.id === viewedPaymentId);
  const [credits, setCredits] = useState(
      existingPayment?.credits ?? paymentCredits ?? packageCredits ?? 8,
    ),
    [price, setPrice] = useState<string | undefined>(
      existingPayment ? String(existingPayment.price) : paymentPrice,
    );
  const [singleRepetitions, setSingleRepetitions] = useState(
    String(member?.single_repetitions ?? 1),
  );
  const [autoRenew, setAutoRenew] = useState(member?.auto_renew ?? false);
  const repetitionCount = Number(singleRepetitions);
  const validRepetitions =
    /^\d+$/.test(singleRepetitions) &&
    repetitionCount >= 1 &&
    repetitionCount <= 52;
  const renewalAllowed =
    credits !== 1 || (validRepetitions && repetitionCount > 1);
  const [paid, setPaid] = useState(() => existingPayment?.paid ?? today()),
    [expires, setExpires] = useState(
      () =>
        existingPayment?.renewal_on ??
        existingPayment?.expires ??
        defaultRenewalDate(today(), credits),
    ),
    [opening, setOpening] = useState(
      String(existingPayment?.opening_used ?? 0),
    );
  const [paymentId] = useState(randomUUID);
  const [confirmPayment, setConfirmPayment] = useState(false);
  const [month, setMonth] = useState(today().slice(0, 7));
  const {
    booking,
    setBooking,
    scheduleSheet,
    setScheduleSheet,
    dateSelection,
    setDateSelection,
    trialName,
    setTrialName,
    moving,
    setMoving,
    dates,
    setDates,
    eventNote,
    setEventNote,
    startDate,
    setStartDate,
    weekdays,
    setWeekdays,
  } = planner;
  const [time, setTime] = useState("09:00");
  const [weekStart, setWeekStart] = useState<string>();
  const [day, setDay] = useState<string>();
  const [previewId, setPreviewId] = useState<string>();
  const [confirmCancellation, setConfirmCancellation] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savedPreviewNote, setSavedPreviewNote] = useState("");
  const [calendarHeight, setCalendarHeight] = useState(0);
  const [cellHeight, setCellHeight] = useState(0);
  const fitMonth = tab === "calendar" && (booking || !day);

  const [packageId, setPackageId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [previousBooking, setPreviousBooking] = useState(booking);
  if (previousBooking !== booking) {
    setPreviousBooking(booking);
    if (!booking) {
      setClient(member?.id ?? "");
      setPackageId("");
      setTime("09:00");
      setMessage("");
    }
  }
  const mail = useSendInviteEmail();
  const cache = useQueryClient();
  const selected = studio.clients.find((c) => c.id === client);
  const packs = studio.packages.filter((p) => p.client === client);
  const reminderPackage =
    member &&
    packs.reduce<(typeof packs)[number] | undefined>(
      (latest, pack) =>
        pack.paid <= today() && (!latest || pack.paid > latest.paid)
          ? pack
          : latest,
      undefined,
    );
  const [reminderDraft, setReminderDraft] = useState<string>();
  const reminderDate =
    reminderPackage?.reminder_on ??
    reminderPackage?.renewal_on ??
    reminderPackage?.expires;
  const reminderChanged =
    !!reminderPackage && !!reminderDraft && reminderDraft !== reminderDate;
  const field = (
    key: string,
    value: string,
    change: (v: string) => void,
    multiline = false,
  ) => (
    <View className="gap-1">
      <Text variant="label">{label(key)}</Text>
      <Input
        aria-label={label(key)}
        value={value}
        onChangeText={change}
        multiline={multiline}
        className={multiline ? "min-h-24 py-3" : undefined}
        style={multiline ? { textAlignVertical: "top" } : undefined}
      />
    </View>
  );
  const button = (key: string, press: () => void, disabled = false) => (
    <Button
      variant={key === "addClient" || key === "invite" ? "default" : "outline"}
      className={key === "addClient" ? "bg-white" : undefined}
      onPress={press}
      disabled={busy || disabled}
    >
      <Text className={key === "addClient" ? "text-black" : undefined}>
        {label(key)}
      </Text>
    </Button>
  );
  function choose(c?: Client) {
    setClient(c?.id ?? "");
    setName(c?.name ?? "");
    setPhone(c?.phone ?? "");
    setNote(c?.note ?? "");
    setEmail("");
    setPrice(undefined);
    setWeekdays([]);
    setPackageId(
      studio.packages.find((p) => p.client === c?.id)?.id ??
        (c ? "unpaid" : ""),
    );
  }
  async function run(
    action: string,
    args: Record<string, Json>,
    after?: (result: string) => void,
  ) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.rpc("studio_change", {
        p_org: org,
        action,
        args: { client: client || null, ...args },
      });
      if (error) throw error;
      if (action === "invite") {
        void cache.invalidateQueries({ queryKey: ["invitations", org] });
        await mail.mutateAsync({
          token: data,
          redirectBase: Linking.createURL(""),
        });
      }
      await refresh();
      after?.(data);
      onToast(action === "invite" ? "inviteSent" : "saved");
    } catch (error) {
      if (action === "invite") void refresh();
      const reason = (error as { message?: string }).message ?? "";
      const key = (
        {
          "studio full": "full",
          "outside package": "outside",
          "insufficient credits": "insufficient",
          "client overlap": "overlap",
          "invitation pending": "invitationPending",
        } as Record<string, string>
      )[reason];
      if (key === "outside" || key === "full") onToast(key);
      else setMessage(label(key ?? "failed"));
    } finally {
      setBusy(false);
    }
  }
  const priceFor = packagePrice(credits);
  const priceInput = price ?? formatAmount(priceFor);
  const priceDraft = (price ?? "").trim().replace(/\s+RSD$/i, "");
  const groupedPrice = /^\d{1,3}(?:,\d{3})+(?:\.0{1,2})?$/.test(priceDraft);
  const plainPrice = /^\d+(?:[.,]0{1,2})?$/.test(priceDraft);
  const priceAmount = Number(
    groupedPrice ? priceDraft.replace(/,/g, "") : priceDraft.replace(",", "."),
  );
  const validPrice =
    !priceDraft || ((groupedPrice || plainPrice) && priceAmount <= 2147483647);
  const customPrice =
    price === undefined
      ? (agreedPrice(credits) ?? null)
      : priceDraft && priceAmount !== standardPrice(credits)
        ? priceAmount
        : null;
  const dirty =
    existingPayment && editing
      ? credits !== existingPayment.credits ||
        !validPrice ||
        priceAmount !== existingPayment.price ||
        paid !== existingPayment.paid ||
        expires !== (existingPayment.renewal_on ?? existingPayment.expires) ||
        Number(opening) !== existingPayment.opening_used
      : !!member &&
        tab === "members" &&
        (name !== member.name ||
          phone !== member.phone ||
          note !== (member.note ?? "") ||
          credits !== (packageCredits ?? 8) ||
          (credits === 1 &&
            (!validRepetitions ||
              repetitionCount !== (member.single_repetitions ?? 1))) ||
          (renewalAllowed && autoRenew) !== member.auto_renew ||
          !validPrice ||
          customPrice !== (agreedPrice(credits) ?? null) ||
          reminderChanged);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  function savePayment() {
    if (!member) return;
    void run(
      viewedPaymentId ? "edit_payment" : "payment",
      {
        id: viewedPaymentId ?? paymentId,
        price: priceDraft ? priceAmount : viewedPaymentId ? priceFor : null,
        credits,
        paid,
        expires:
          existingPayment &&
          expires === (existingPayment.renewal_on ?? existingPayment.expires)
            ? existingPayment.expires
            : addDays(expires, 1),
        ...(existingPayment &&
        expires === (existingPayment.renewal_on ?? existingPayment.expires)
          ? {}
          : { planned_renewal_on: expires }),
        opening_used: opening,
      },
      () => {
        if (viewedPaymentId) onMemberSaved();
        else if (router.canGoBack()) router.back();
        else
          router.replace({
            pathname: "/studio/members/[memberId]",
            params: { org, memberId: member.id },
          });
      },
    );
  }

  async function saveMember() {
    if (
      !member ||
      busy ||
      !name.trim() ||
      !validPrice ||
      (credits === 1 && !validRepetitions)
    )
      return;
    setBusy(true);
    onSavingEdit(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("save_studio_member_and_package", {
        p_org: org,
        p_args: {
          client: member.id,
          name,
          phone,
          note,
          credits,
          price: customPrice,
          auto_renew: renewalAllowed && autoRenew,
          ...(reminderChanged && reminderPackage
            ? {
                reminder_package: reminderPackage.id,
                reminder_date: reminderDraft,
              }
            : {}),
          ...(credits === 1 ? { single_repetitions: repetitionCount } : {}),
        },
      });
      if (error) throw error;
      await refresh();
      setName(name.trim());
      setPhone(phone.trim());
      setPrice(undefined);
      setReminderDraft(undefined);
      onMemberSaved();
      onToast("saved");
    } catch {
      setMessage(label("failed"));
    } finally {
      setBusy(false);
      onSavingEdit(false);
    }
  }

  async function cancelOwnSession(sessionId: string, after?: () => void) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("cancel_my_studio_session", {
        p_org: org,
        p_session: sessionId,
      });
      if (error) throw error;
      await refresh();
      after?.();
      onToast("saved");
    } catch {
      setMessage(label("failed"));
    } finally {
      setBusy(false);
    }
  }

  const picker = (
    <ChoiceDropdown
      label={label("chooseClient")}
      value={client}
      options={studio.clients
        .filter((c) => !c.archived)
        .map((c) => ({ value: c.id, label: clientName(c) }))}
      onChange={(id) => choose(studio.clients.find((c) => c.id === id))}
    />
  );
  const paymentRecords = studio.manager ? packs : studio.packages;
  const selectedPayment = paymentRecords.find(
    (payment) => payment.id === viewedPaymentId,
  );
  const paymentRow = (title: string, onPress: () => void, key = title) => (
    <Button
      key={key}
      variant="ghost"
      className="h-auto justify-start px-2 py-2"
      contentClassName="flex-1 justify-between"
      onPress={onPress}
    >
      <Text wrapLongWords className="min-w-0 flex-1">
        {title}
      </Text>
      <ChevronRight size={18} color={colors.mutedForeground} aria-hidden />
    </Button>
  );
  const dateOf = (value: string) => studioDate(new Date(value));
  const clock = (value: string) =>
    new Date(value).toLocaleTimeString("sr-Latn", {
      timeZone: "Europe/Belgrade",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    });
  const selectedPackage = packs.find((pack) => pack.id === packageId);
  const trial = trialName !== undefined;
  const standalone = trial || packageId === "unpaid";
  const recurring =
    booking && !moving && !!selectedPackage && weekdays.length > 0;
  const scheduled = studio.sessions.filter(
    (session) =>
      session.package === packageId && session.status !== "cancelled",
  );
  const available = selectedPackage
    ? Math.max(
        0,
        selectedPackage.credits -
          selectedPackage.opening_used -
          scheduled.length,
      )
    : standalone
      ? 52
      : 0;
  const existingDays = new Set(
    scheduled.map((session) => dateOf(session.starts)),
  );
  const todayDate = today();
  const firstDay = [startDate, selectedPackage?.paid ?? todayDate, todayDate]
    .sort()
    .at(-1)!;
  const recurringDates =
    selectedPackage && recurring
      ? Array.from(
          { length: 7 * (available + existingDays.size) },
          (_, offset) => {
            const date = new Date(firstDay + "T12:00:00Z");
            date.setUTCDate(date.getUTCDate() + offset);
            return {
              day: date.toISOString().slice(0, 10),
              weekday: date.getUTCDay(),
            };
          },
        )
          .filter(
            ({ day, weekday }) =>
              weekdays.includes(weekday) &&
              day >= selectedPackage.paid &&
              day < selectedPackage.expires &&
              !existingDays.has(day),
          )
          .slice(0, available)
          .map(({ day }) => day)
      : [];
  const requestedDates = recurring ? recurringDates : dates;
  const marks: NonNullable<
    React.ComponentProps<typeof Calendar>["markedDates"]
  > = {};
  for (const session of studio.sessions) {
    if (session.status !== "cancelled")
      marks[dateOf(session.starts)] = { marked: true };
  }
  for (const day of requestedDates) {
    if (!booking || day >= todayDate)
      marks[day] = { ...marks[day], selected: true };
  }
  if (requestedDates.includes(todayDate)) {
    marks[todayDate] = {
      ...marks[todayDate],
      selectedColor: colors.feature,
      selectedTextColor: colors.featureForeground,
      dotColor: colors.featureForeground,
    };
  }
  const sessionsByDay = new Map<string, Session[]>();
  for (const session of studio.sessions) {
    if (session.status === "cancelled") continue;
    const date = dateOf(session.starts);
    const sessions = sessionsByDay.get(date) ?? [];
    sessions.push(session);
    sessionsByDay.set(date, sessions);
  }
  const preview = studio.sessions.find((session) => session.id === previewId);

  const week = weekStart
    ? Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
    : [];
  function moveDay(offset: number) {
    if (!day || !weekStart) return;
    const next = addDays(day, offset);
    if (next < weekStart) setWeekStart(addDays(weekStart, -7));
    if (next > addDays(weekStart, 6)) setWeekStart(addDays(weekStart, 7));
    setDay(next);
  }
  const daySwipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dx) > 16 &&
      Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => {
      if (Math.abs(gesture.dx) > 35) moveDay(gesture.dx < 0 ? 1 : -1);
    },
  });
  const sessionClient = (session: Session) =>
    studio.clients.find(
      (client) =>
        client.id ===
        (session.client ??
          studio.packages.find((pack) => pack.id === session.package)?.client),
    );
  const attendeeName = (session: Session) => {
    const client = sessionClient(session);
    return session.trial_name ?? (client && clientName(client));
  };

  function openDay(date: string) {
    setWeekStart(date);
    setDay(date);
  }

  function showSession(session: Session) {
    setMessage("");
    setNoteDraft(session.note ?? "");
    setSavedPreviewNote(session.note ?? "");
    setConfirmCancellation(false);
    setPreviewId(session.id);
  }

  function renderSession(session: Session, openable = false) {
    const client = sessionClient(session);
    const attendee = attendeeName(session);
    if (!attendee) return null;
    const content = (
      <>
        <UserAvatar
          userId=""
          path={client?.avatar_path ?? null}
          name={attendee}
          size={32}
          presenceSize={0}
        />
        <View className="min-w-0 flex-1 gap-1">
          <Text wrapLongWords className="font-semibold text-zinc-900">
            {attendee}
          </Text>
          {openable ? (
            <Text className="text-zinc-800">
              {clock(session.starts)} · {label(session.status)}
              {session.trial_name ? ` · ${label("trialBadge")}` : ""}
            </Text>
          ) : session.trial_name ? (
            <Text className="text-zinc-800">{label("trialBadge")}</Text>
          ) : null}
          {openable && !!session.note && (
            <Text wrapLongWords className="text-zinc-900">
              {session.note}
            </Text>
          )}
        </View>
      </>
    );
    const style = { backgroundColor: trainingColor(clock(session.starts)) };
    const className = "flex-row items-center gap-3 rounded-xl px-3 py-2";
    return openable ? (
      <Pressable
        key={session.id}
        role="button"
        className={className}
        style={style}
        onPress={() => showSession(session)}
      >
        {content}
      </Pressable>
    ) : (
      <View className={className} style={style}>
        {content}
      </View>
    );
  }

  function canSelectDate(date: string) {
    return (
      date >= todayDate &&
      (!selectedPackage ||
        (date >= selectedPackage.paid &&
          date < selectedPackage.expires &&
          (moving || !existingDays.has(date))))
    );
  }

  function closeScheduleSheet() {
    if (busy) return;
    if (dateSelection || trial || moving) setScheduleSheet(false);
    else planner.toggle();
  }

  function scheduleDate(date: string) {
    if (!canSelectDate(date)) return;
    if (recurring) {
      setStartDate(date);
      return;
    }
    setDates((previous) => {
      if (previous.includes(date))
        return previous.filter((selectedDay) => selectedDay !== date);
      if (moving || trial) return [date];
      if (previous.length >= available) return previous;
      return [...previous, date].sort();
    });
  }

  function reschedule(session: Session) {
    setPreviewId(undefined);
    choose(sessionClient(session));
    const date = dateOf(session.starts);
    setMonth(date.slice(0, 7));
    setPackageId(session.package ?? "unpaid");
    setTrialName(session.trial_name ?? undefined);
    setBooking(true);
    setMoving(session.id);
    setDates([date]);
    setTime(clock(session.starts));
    setEventNote(session.note ?? "");
    setScheduleSheet(true);
  }

  const previewBooked =
    !!preview &&
    preview.status === "booked" &&
    !sessionClient(preview)?.archived;
  const previewUpcoming =
    previewBooked && !!preview && Date.parse(preview.starts) > now;
  const canEditPreviewNote = studio.manager && preview?.status === "booked";
  const previewNoteChanged = noteDraft.trim() !== savedPreviewNote.trim();
  const previewArgs = preview && {
    client: sessionClient(preview)?.id ?? null,
    package: preview.package,
    session: preview.id,
  };
  const closePreview = () => setPreviewId(undefined);
  async function savePreviewNote(sessionId: string) {
    const value = noteDraft.trim();
    if (
      busy ||
      !canEditPreviewNote ||
      !previewNoteChanged ||
      value.length > 2000
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("edit_studio_session_note", {
        p_org: org,
        p_session: sessionId,
        p_note: value,
        p_expected_note: savedPreviewNote,
      });
      if (error) throw error;
      setSavedPreviewNote(value);
      await refresh();
      onToast("saved");
    } catch {
      setMessage(label("failed"));
    } finally {
      setBusy(false);
    }
  }
  const locale = i18n.language;
  const saveBookingAction = (iconOnly = false) => (
    <Button
      size={iconOnly ? "icon" : "default"}
      aria-label={iconOnly ? label("save") : undefined}
      loading={busy}
      disabled={
        (trial
          ? !trialName.trim() || trialName.trim().length > 100
          : !client || !packageId) ||
        !requestedDates.length ||
        requestedDates.some((day) => !canSelectDate(day)) ||
        (!moving && requestedDates.length > available) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
      }
      onPress={() =>
        void run(
          moving
            ? standalone
              ? "standalone_move"
              : "move"
            : standalone
              ? "standalone_book"
              : "book",
          {
            session: moving || null,
            client: trial ? null : client,
            package: standalone ? null : packageId,
            trial_name: trial ? trialName.trim() : null,
            starts: requestedDates.map((day) => day + " " + time),
            minutes:
              studio.sessions.find((session) => session.id === moving)
                ?.minutes ?? studioSessionMinutes,
            note: eventNote,
          },
          () => {
            setBooking(false);
            setScheduleSheet(false);
            setDateSelection(false);
            setTrialName(undefined);
            setMoving("");
            setDates([]);
            setWeekdays([]);
            setStartDate(today());
          },
        )
      }
    >
      {iconOnly ? (
        <CheckCheck size={18} color={colors.primaryForeground} aria-hidden />
      ) : (
        <Text>{label("save")}</Text>
      )}
    </Button>
  );
  return renderScreen(
    <>
      {tab === "payment" && member && (
        <Card>
          <CardTitle divided>
            {label(viewedPaymentId ? "recordedPayment" : "record")}
          </CardTitle>
          <View className="gap-1">
            <Text variant="label">{label("packageType")}</Text>
            <ChoiceDropdown
              required
              label={label("packageType")}
              value={credits}
              options={[8, 12, 1].map((value) => ({
                value,
                label: label(`packageType${value}`),
              }))}
              onChange={(value) => {
                if (value && value !== credits) {
                  setCredits(value);
                  setExpires(defaultRenewalDate(paid, value));
                  setPrice(undefined);
                }
              }}
            />
          </View>
          <View className="gap-1">
            <Text variant="label">{label("payment")}</Text>
            <Input
              aria-label={label("payment")}
              value={priceInput}
              onChangeText={setPrice}
              keyboardType="number-pad"
              selectTextOnFocus
              invalid={!validPrice}
            />
          </View>
          <StudioDateField
            label={label("paid")}
            value={paid}
            onChange={(value) => {
              setPaid(value);
              setExpires(defaultRenewalDate(value, credits));
            }}
          />
          <StudioDateField
            label={label("expires")}
            value={expires}
            minDate={paid}
            onChange={(value) => {
              if (value >= paid) setExpires(value);
            }}
          />
          {field("opening", opening, setOpening)}
        </Card>
      )}
      {(tab === "members" || tab === "newMember") && (
        <>
          {studio.manager && (tab === "newMember" || member) && (
            <Card>
              <CardTitle divided className="text-xl">
                {label(member ? "memberDetails" : "newClient")}
              </CardTitle>
              {field("name", name, setName)}
              {field("phone", phone, setPhone)}
              {field("note", note, setNote, true)}
              {!member &&
                button(
                  "addClient",
                  () =>
                    void run(
                      "client",
                      { client: null, name, phone, note },
                      () =>
                        router.replace({
                          pathname: "/studio/members",
                          params: { org },
                        }),
                    ),
                  !name.trim(),
                )}
            </Card>
          )}
          {studio.manager && !member && tab === "members" && (
            <Card>
              <CardRows>
                {studio.clients
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <NavigationRow
                      key={c.id}
                      leading={
                        <UserAvatar
                          userId=""
                          path={c.avatar_path ?? null}
                          name={c.name}
                          size={36}
                          presenceSize={0}
                        />
                      }
                      label={clientName(c)}
                      push
                      href={{
                        pathname: "/studio/members/[memberId]",
                        params: { memberId: c.id, org },
                      }}
                    />
                  ))}
              </CardRows>
              {!studio.clients.length && (
                <Text variant="muted">{label("noMembers")}</Text>
              )}
            </Card>
          )}
          {member && studio.manager && (
            <Card>
              <CardTitle divided className="text-xl">
                {label("packageSettings")}
              </CardTitle>
              <ReadOnlyField
                label={label("paymentStatus")}
                value={label(
                  packs.some(
                    (pack) => pack.paid <= today() && pack.expires > today(),
                  )
                    ? "activePackage"
                    : "noActivePackage",
                )}
              />
              <View className="gap-2">
                <Text variant="label">{label("packageType")}</Text>
                <ChoiceDropdown<number>
                  required
                  label={label("packageType")}
                  value={credits}
                  options={[8, 12, 1].map((value) => ({
                    value,
                    label: label(`packageType${value}`),
                  }))}
                  onChange={(v) => {
                    setCredits(v ?? 8);
                    setPrice(undefined);
                  }}
                />
              </View>
              {credits === 1 && (
                <View className="gap-1">
                  <Text variant="label">{label("singleRepetitions")}</Text>
                  <Input
                    aria-label={label("singleRepetitions")}
                    keyboardType="number-pad"
                    value={singleRepetitions}
                    onChangeText={setSingleRepetitions}
                    invalid={!validRepetitions}
                  />
                </View>
              )}
              <View className="gap-1">
                <Text variant="label">{label("override")}</Text>
                <Input
                  aria-label={label("override")}
                  value={priceInput}
                  onChangeText={setPrice}
                  onBlur={() => {
                    if (price !== undefined && priceDraft && validPrice)
                      setPrice(formatAmount(priceAmount));
                  }}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  invalid={!validPrice}
                />
              </View>
              <Pressable
                role="switch"
                aria-label={label("autoRenew")}
                accessibilityState={{
                  checked: renewalAllowed && autoRenew,
                  disabled: !renewalAllowed || busy,
                }}
                disabled={!renewalAllowed || busy}
                className={`min-h-touch flex-row items-center justify-between gap-3 ${!renewalAllowed ? "opacity-50" : ""}`}
                onPress={() => setAutoRenew((value) => !value)}
              >
                <Text variant="label">{label("autoRenew")}</Text>
                <View
                  aria-hidden
                  className={`h-6 w-10 justify-center rounded-full border px-0.5 ${renewalAllowed && autoRenew ? "items-end border-primary bg-primary" : "items-start border-muted-foreground bg-muted"}`}
                >
                  <View
                    className={`h-4 w-4 rounded-full ${renewalAllowed && autoRenew ? "bg-primary-foreground" : "bg-muted-foreground"}`}
                  />
                </View>
              </Pressable>
              {reminderPackage && (
                <StudioDateField
                  label={label("renewalReminderDate")}
                  value={reminderDraft ?? reminderDate ?? ""}
                  onChange={setReminderDraft}
                />
              )}
            </Card>
          )}
          {member && !editing && (
            <StudioTrainingHistory
              org={org}
              memberId={member.id}
              defaultCredits={packageCredits}
              sessions={studio.sessions.filter(
                (session) =>
                  session.client === member.id ||
                  packs.some((pack) => pack.id === session.package),
              )}
              formatStart={(starts) => `${formatStudioDate(dateOf(starts))} · ${clock(starts)}`}
              onPaid={async () => {
                await refresh();
                onToast("saved");
              }}
            />
          )}
          {(!studio.manager || member) && (
            <Card>
              <CardHeader
                divided
                className="flex-row flex-wrap items-center justify-between gap-2"
              >
                <CardTitle className="grow text-xl">
                  {label("paymentHistory")}
                </CardTitle>
                {member && studio.manager && (
                  <Button
                    variant="default"
                    size="icon"
                    aria-label={label("record")}
                    className="ml-auto"
                    disabled={busy}
                    onPress={() =>
                      router.push({
                        pathname: "/studio/members/[memberId]/payments/new",
                        params: {
                          org,
                          memberId: member.id,
                          credits: String(credits),
                          ...(priceDraft && validPrice
                            ? { amount: String(priceAmount) }
                            : {}),
                        },
                      })
                    }
                  >
                    <Plus
                      size={18}
                      color={colors.primaryForeground}
                      aria-hidden
                    />
                  </Button>
                )}
              </CardHeader>
              <ScrollView
                nestedScrollEnabled
                className="max-h-[224px]"
                accessibilityLabel={label("paymentHistory")}
              >
                <CardRows className="gap-0">
                  {paymentRecords.map((payment) =>
                    paymentRow(
                      `${formatStudioDate(payment.paid)} · ${formatAmount(payment.price)}`,
                      () =>
                        router.push({
                          pathname: "/studio/payments/[paymentId]",
                          params: {
                            org,
                            paymentId: payment.id,
                            memberId: member?.id,
                          },
                        }),
                      payment.id,
                    ),
                  )}
                </CardRows>
              </ScrollView>
              {!paymentRecords.length && (
                <Text variant="muted">{label("noPayments")}</Text>
              )}
            </Card>
          )}
          {member && studio.manager && !member.linked && (
            <Card>
              <CardTitle divided className="text-xl">
                {label("studioInvitation")}
              </CardTitle>
              <View className="gap-2">
                <Text variant="label">{label("email")}</Text>
                <Input aria-label={label("email")} keyboardType="email-address"
                  value={member.pending_invitation_email ?? email} onChangeText={setEmail}
                  autoCapitalize="none" editable={!busy && !member.pending_invitation_email} />
              </View>
              {button(
                "invite",
                () => void run("invite", { email }),
                !!member.pending_invitation_email || !email.includes("@"),
              )}
            </Card>
          )}
        </>
      )}
      {tab === "paymentDetails" &&
        (selectedPayment ? (
          (() => {
            const p = selectedPayment;
            const rows = studio.sessions.filter((s) => s.package === p.id);
            const held =
              p.opening_used + rows.filter((s) => s.status === "held").length;
            const booked = rows.filter((s) => s.status === "booked").length;
            return (
              <Card>
                <ReadOnlyField
                  label={label("credits")}
                  value={String(p.credits)}
                />
                <ReadOnlyField
                  label={label("payment")}
                  value={formatAmount(p.price)}
                />
                <ReadOnlyField
                  label={label("paid")}
                  value={formatStudioDate(p.paid)}
                />
                <ReadOnlyField
                  label={label("expires")}
                  value={formatStudioDate(p.renewal_on ?? p.expires)}
                />
                <ReadOnlyField label={label("held")} value={String(held)} />
                <ReadOnlyField label={label("booked")} value={String(booked)} />
                <ReadOnlyField
                  label={label("free")}
                  value={String(p.credits - held - booked)}
                />
              </Card>
            );
          })()
        ) : (
          <Text>{label("unavailable")}</Text>
        ))}
      {tab === "calendar" && (
        <>
          {booking && (dateSelection || trial || moving) && (
            <Text variant="label" className="pb-2 text-center">
              {label("chooseDates")}
            </Text>
          )}
          {!booking && day ? (
            <View className="gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setMonth(day.slice(0, 7));
                    setDay(undefined);
                  }}
                >
                  <ChevronLeft
                    size={18}
                    color={colors.foreground}
                    aria-hidden
                  />
                  <Text>{label("wholeMonth")}</Text>
                </Button>
                <View className="flex-row">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={label("previousDay")}
                    onPress={() => moveDay(-1)}
                  >
                    <ChevronLeft
                      size={18}
                      color={colors.foreground}
                      aria-hidden
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={label("nextDay")}
                    onPress={() => moveDay(1)}
                  >
                    <ChevronRight
                      size={18}
                      color={colors.foreground}
                      aria-hidden
                    />
                  </Button>
                </View>
              </View>
              <View className="flex-row gap-1">
                {week.map((date) => (
                  <Button
                    key={date}
                    size="sm"
                    variant={day === date ? "default" : "outline"}
                    className="flex-1 px-0"
                    aria-label={formatStudioDate(date)}
                    aria-pressed={day === date}
                    onPress={() => setDay(date)}
                  >
                    <Text className={date === todayDate ? "underline" : undefined}>
                      {Number(date.slice(-2))}
                    </Text>
                  </Button>
                ))}
              </View>
              <Text variant="h3" role="heading" className="my-3 text-center">
                {capitalize(
                  new Intl.DateTimeFormat(locale, {
                    weekday: "long",
                    timeZone: "UTC",
                  }).format(new Date(day + "T12:00:00Z")),
                  locale,
                )}
                {" · "}
                {formatStudioDate(day)}
              </Text>
              <View className="gap-6">
                {studio.manager && day >= todayDate && (
                  <View className="flex-row flex-wrap gap-2">
                    {button("planTrial", () => {
                      choose();
                      setTrialName("");
                      setMoving("");
                      setMonth(day.slice(0, 7));
                      setBooking(true);
                      setScheduleSheet(true);
                      setDates([day]);
                      setTime("09:00");
                      setEventNote("");
                    })}
                  </View>
                )}
                <View {...daySwipe.panHandlers} className="gap-4">
                  {!sessionsByDay.get(day)?.length && (
                    <Text variant="muted">{label("noSessionsOnDay")}</Text>
                  )}
                  {sessionsByDay
                    .get(day)
                    ?.map((session) => renderSession(session, true))}
                </View>
              </View>
            </View>
          ) : (
            <View className="min-h-0 flex-1">
              <Card className="min-h-0 flex-1 gap-0 overflow-hidden p-0 sm:p-0">
                <View
                  className={fitMonth ? "min-h-0 flex-1" : "gap-2"}
                  onLayout={
                    fitMonth
                      ? (event) =>
                          setCalendarHeight(
                            Math.floor(event.nativeEvent.layout.height),
                          )
                      : undefined
                  }
                >
                  {(!fitMonth || calendarHeight > 0) && (
                    <Calendar
                      style={fitMonth ? { height: calendarHeight } : undefined}
                      key={
                        scheme +
                        locale +
                        String(booking) +
                        String(dateSelection)
                      }
                      current={month + "-01"}
                      minDate={booking ? todayDate : undefined}
                      disableAllTouchEventsForDisabledDays={booking}
                      firstDay={1}
                      markedDates={marks}
                      dayComponent={({ date }) => {
                        if (!date) return null;
                        const day = date.dateString;
                        const highlighted =
                          booking && requestedDates.includes(day);
                        const disabledDay =
                          booking &&
                          (!canSelectDate(day) ||
                            (!dateSelection && !trial && !moving));
                        const weekday = new Date(
                          day + "T12:00:00Z",
                        ).getUTCDay();
                        const daysToNextMonday =
                          weekday === 0 ? 1 : 8 - weekday;
                        const lastRow =
                          addDays(day, daysToNextMonday).slice(0, 7) > month;
                        const sessions = (sessionsByDay.get(day) ?? []).filter(
                          (session) =>
                            session.status === "held" ||
                            (session.status === "booked" &&
                              Date.parse(session.starts) > now),
                        );
                        const chipCount = Math.max(
                          0,
                          Math.floor(
                            (cellHeight - calendarDateAreaHeight) / 29,
                          ),
                        );
                        const hiddenCount = Math.max(
                          0,
                          sessions.length - chipCount,
                        );
                        return (
                          <View
                            className="w-full flex-1 overflow-hidden border-border px-0.5"
                            style={
                              highlighted
                                ? {
                                    borderWidth: 2,
                                    borderColor: colors.featureForeground,
                                  }
                                : {
                                    borderRightWidth: weekday === 0 ? 0 : 1,
                                    borderBottomWidth: lastRow ? 0 : 1,
                                  }
                            }
                            onLayout={(event) =>
                              setCellHeight(
                                Math.floor(event.nativeEvent.layout.height),
                              )
                            }
                          >
                            <Pressable
                              className="absolute inset-0 flex-row items-start justify-center gap-0.5 pt-0.5"
                              role="button"
                              aria-label={formatStudioDate(day)}
                              disabled={disabledDay}
                              aria-pressed={booking ? highlighted : undefined}
                              onPress={() =>
                                booking ? scheduleDate(day) : openDay(day)
                              }
                            >
                              <View className="items-center">
                                <Text
                                  className={
                                    disabledDay
                                      ? "text-muted-foreground"
                                      : day === todayDate
                                        ? "font-bold"
                                        : undefined
                                  }
                                >
                                  {date.day}
                                </Text>
                                {day === todayDate && (
                                  <View className="h-0.5 w-3 rounded-full bg-feature-foreground" />
                                )}
                              </View>
                              {hiddenCount > 0 && (
                                <Text className="mt-0.5 rounded-full border border-red-800 bg-red-700 px-0.5 text-[10px] font-bold leading-3 text-white">
                                  +{hiddenCount}
                                </Text>
                              )}
                            </Pressable>
                            <View
                              pointerEvents="none"
                              style={{ height: calendarDateAreaHeight }}
                            />
                            {sessions.slice(0, chipCount).map((session) => (
                              <Pressable
                                key={session.id}
                                role="button"
                                className="mb-px h-7 w-full justify-center rounded px-0.5"
                                style={{
                                  backgroundColor: trainingColor(
                                    clock(session.starts),
                                  ),
                                }}
                                aria-label={`${attendeeName(session)}, ${clock(session.starts)}`}
                                onPress={() =>
                                  booking
                                    ? scheduleDate(day)
                                    : showSession(session)
                                }
                              >
                                <Text
                                  numberOfLines={1}
                                  className="text-xs font-semibold leading-[13px] text-zinc-900"
                                >
                                  {attendeeName(session)}
                                </Text>
                                <Text className="text-xs leading-[13px] text-zinc-900">
                                  {clock(session.starts)}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        );
                      }}
                      theme={{
                        ...(fitMonth
                          ? {
                              "stylesheet.calendar.main": {
                                container: {
                                  paddingHorizontal: 0,
                                  backgroundColor: colors.card,
                                },
                                monthView: {
                                  flex: 1,
                                  borderTopColor: colors.border,
                                  borderTopWidth: 1,
                                },
                                week: {
                                  flex: 1,
                                  minHeight: 0,
                                  flexDirection: "row",
                                },
                              },
                            }
                          : { weekVerticalMargin: 0 }),
                        calendarBackground: colors.card,
                        dayTextColor: colors.foreground,
                        textDisabledColor: colors.mutedForeground,
                        monthTextColor: colors.foreground,
                        arrowColor: colors.primary,
                        selectedDayBackgroundColor: colors.primary,
                        selectedDayTextColor: colors.primaryForeground,
                        todayBackgroundColor: colors.feature,
                        todayTextColor: colors.featureForeground,
                        todayDotColor: colors.featureForeground,
                        dotColor: colors.primary,
                        selectedDotColor: colors.primaryForeground,
                      }}
                      onMonthChange={(d) => {
                        setMonth(d.dateString.slice(0, 7));
                        if (!booking) setDates([]);
                      }}
                    />
                  )}
                </View>
              </Card>
            </View>
          )}
          {booking && scheduleSheet && studio.manager && (
            <Dialog
              presentation="bottom"
              title={label(moving ? "move" : trial ? "planTrial" : "plan")}
              closeLabel={t("common:actions.close")}
              onClose={closeScheduleSheet}
              contentClassName="gap-6 p-5"
              footer={
                <>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onPress={closeScheduleSheet}
                  >
                    <Text>{t("common:actions.close")}</Text>
                  </Button>
                  {trial || moving ? (
                    saveBookingAction()
                  ) : (
                    <Button
                      disabled={!client || !packageId || available === 0}
                      onPress={() => {
                        setDates((previous) =>
                          previous.filter(canSelectDate).slice(0, available),
                        );
                        if (selectedPackage) {
                          const firstEligibleDay =
                            selectedPackage.paid > todayDate
                              ? selectedPackage.paid
                              : todayDate;
                          const firstVisibleDay =
                            dates.find(canSelectDate) ?? firstEligibleDay;
                          setMonth(firstVisibleDay.slice(0, 7));
                        }
                        setDateSelection(true);
                        setScheduleSheet(false);
                      }}
                    >
                      <Text>{label("nextBookingStep")}</Text>
                    </Button>
                  )}
                </>
              }
            >
              {trial ? (
                field("trialName", trialName, setTrialName)
              ) : (
                <>
                  <View className="gap-2">
                    <Text variant="label">
                      {label(moving ? "client" : "chooseClient")}
                    </Text>
                    {moving ? <Text>{selected && clientName(selected)}</Text> : picker}
                  </View>
                  {!moving && (
                    <View className="gap-2">
                      <Text variant="label">{label("package")}</Text>
                      <ChoiceDropdown
                        required
                        label={label("package")}
                        value={packageId}
                        onChange={(v) => {
                          setWeekdays([]);
                          setPackageId(v ?? "");
                        }}
                        options={[
                          ...packs.slice(0, 1).map((p) => ({
                            value: p.id,
                            label: label(`packageType${p.credits}`),
                          })),
                          { value: "unpaid", label: label("unpaidBooking") },
                        ]}
                      />
                      {selectedPackage && (
                        <View className="self-start rounded-full bg-feature px-3 py-1.5">
                          <Text
                            variant="label"
                            className="text-feature-foreground"
                          >
                            {t("studio.remainingSessions", {
                              count: Math.max(
                                0,
                                available - requestedDates.length,
                              ),
                            })}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                  {!moving && selectedPackage && (
                    <View className="gap-2">
                      <Text variant="label">{label("weekdays")}</Text>
                      <ChoiceDropdown<number>
                        multiple
                        label={label("weekdays")}
                        placeholder={label("chooseWeekdays")}
                        value={weekdays}
                        options={[1, 2, 3, 4, 5, 6, 0].map((value) => ({
                          value,
                          label: LocaleConfig.locales[locale]!.dayNames[value]!,
                        }))}
                        onChange={setWeekdays}
                      />
                    </View>
                  )}
                  {recurring &&
                    selectedPackage &&
                    recurringDates.length < available && (
                      <Text variant="muted">{label("notAllSessionsFit")}</Text>
                    )}
                </>
              )}
              {(moving || trial) && dates[0] && (
                <StudioDateField
                  label={label("newSessionDate")}
                  minDate={todayDate}
                  value={dates[0]}
                  onChange={(date) => setDates([date])}
                />
              )}
              <TimePicker
                label={label("time")}
                value={time}
                onChange={setTime}
              />
              {field("eventNote", eventNote, setEventNote, true)}
              {!!message && <Text role="alert">{message}</Text>}
            </Dialog>
          )}
        </>
      )}
      {preview && previewArgs && (
        <Dialog
          presentation="bottom"
          title={label("trainingPreview")}
          closeLabel={t("common:actions.close")}
          onClose={closePreview}
          contentClassName="gap-6 p-5"
          headerAction={
            canEditPreviewNote &&
            previewNoteChanged && (
              <Button
                size="icon"
                aria-label={label("save")}
                loading={busy}
                disabled={noteDraft.trim().length > 2000}
                onPress={() => void savePreviewNote(preview.id)}
              >
                <CheckCheck
                  size={18}
                  color={colors.primaryForeground}
                  aria-hidden
                />
              </Button>
            )
          }
          footer={
            confirmCancellation ? (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onPress={() => setConfirmCancellation(false)}
                >
                  <Text>{t("common:no")}</Text>
                </Button>
                <Button
                  variant="destructive"
                  loading={busy}
                  onPress={() => {
                    if (studio.manager)
                      void run(
                        preview.package ? "cancelled" : "standalone_cancelled",
                        previewArgs,
                        closePreview,
                      );
                    else void cancelOwnSession(preview.id, closePreview);
                  }}
                >
                  <Text>{t("common:yes")}</Text>
                </Button>
              </>
            ) : (
              <>
                {(studio.manager ? previewBooked : previewUpcoming) && (
                  <Button
                    variant="destructiveOutline"
                    size="sm"
                    disabled={busy}
                    onPress={() => setConfirmCancellation(true)}
                  >
                    <Text>{label("cancel")}</Text>
                  </Button>
                )}
                {studio.manager && previewBooked && (
                  <>
                    <Button
                      size="sm"
                      disabled={busy}
                      onPress={() =>
                        void run(
                          preview.package ? "held" : "standalone_held",
                          previewArgs,
                          closePreview,
                        )
                      }
                    >
                      <Text>{label("held")}</Text>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onPress={() => reschedule(preview)}
                    >
                      <Text>{label("move")}</Text>
                    </Button>
                  </>
                )}
              </>
            )
          }
        >
          {renderSession(preview)}
          <ReadOnlyField
            label={label("sessionDate")}
            value={formatStudioDate(dateOf(preview.starts))}
          />
          <View className="flex-row gap-3">
            <View className="min-w-0 flex-1">
              <ReadOnlyField
                label={label("sessionStart")}
                value={clock(preview.starts)}
              />
            </View>
            <View className="min-w-0 flex-1">
              <ReadOnlyField
                label={label("sessionStatus")}
                value={label(preview.status)}
              />
            </View>
          </View>
          <ReadOnlyField
            label={label("sessionPaid")}
            value={t(preview.package ? "common:yes" : "common:no")}
          />
          {studio.manager &&
            (canEditPreviewNote ? (
              field("eventNote", noteDraft, setNoteDraft, true)
            ) : (
              <ReadOnlyField
                label={label("eventNote")}
                value={preview.note || "—"}
              />
            ))}
          {confirmCancellation && (
            <Text role="alert">{label("confirmCancelSession")}</Text>
          )}
          {!!message && <Text role="alert">{message}</Text>}
        </Dialog>
      )}
      {tab === "calendar" && studio.manager && (
        <StudioRepeatOffer
          org={org}
          preferredPackage={repeatPackage}
          active={!booking && !preview}
          onBooked={async () => {
            await refresh();
            onToast("saved");
          }}
        />
      )}
      {confirmPayment && member && (
        <ConfirmDialog
          message={label("confirmRecordPayment")}
          variant="default"
          loading={busy}
          disabled={busy}
          onCancel={() => {
            if (!busy) setConfirmPayment(false);
          }}
          onConfirm={() => {
            setConfirmPayment(false);
            savePayment();
          }}
        />
      )}
      {!!message && <Text role="alert">{message}</Text>}
    </>,
    tab === "payment" && member ? (
      <Button
        size="icon"
        aria-label={label(viewedPaymentId ? "save" : "recordAction")}
        loading={busy}
        disabled={
          busy ||
          !validPrice ||
          (price !== undefined && !priceDraft) ||
          expires < paid ||
          !/^\d+$/.test(opening) ||
          Number(opening) > credits
        }
        onPress={() =>
          viewedPaymentId ? savePayment() : setConfirmPayment(true)
        }
      >
        <CheckCheck size={18} color={colors.primaryForeground} aria-hidden />
      </Button>
    ) : tab === "members" && member && dirty ? (
      <Button
        size="icon"
        aria-label={label("save")}
        loading={busy}
        disabled={
          !name.trim() ||
          !validPrice ||
          (credits === 1 && !validRepetitions)
        }
        onPress={() => void saveMember()}
      >
        <CheckCheck size={18} color={colors.primaryForeground} aria-hidden />
      </Button>
    ) : booking && dateSelection ? (
      saveBookingAction(true)
    ) : undefined,
    busy,
    fitMonth,
  );
}
