import { formatWholeAmount } from "@/lib/format";
import { UserAvatar } from "@/components/user-avatar";
import { TimePicker } from "@/components/time-picker";
import { Dialog } from "@/components/dialog";
import { AnchoredMenu } from "@/components/anchored-menu";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CalendarDays,
  CalendarClock,
  CheckCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  TriangleAlert,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react-native";
import { FloatingAction } from "@/components/floating-action";
import { BottomNav } from "@/components/bottom-nav";
import { DetailActionMenu } from "@/components/detail-action-menu";
import { ReadOnlyField } from "@/components/read-only-field";
import i18nInstance from "@/lib/i18n";
import { useEffect, useState, type ReactNode } from "react";
import {
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import {
  router,
  useLocalSearchParams,
  usePathname,
  usePreventRemove,
} from "expo-router";
import { ConfirmDialog } from "@/components/confirm-button";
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

function syncCalendarLocale(locale: string) {
  LocaleConfig.locales[locale] = {
    monthNames: Array.from({ length: 12 }, (_, i) =>
      new Date(2024, i, 1).toLocaleDateString(locale, { month: "long" }),
    ),
    monthNamesShort: Array.from({ length: 12 }, (_, i) =>
      new Date(2024, i, 1).toLocaleDateString(locale, { month: "short" }),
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
const memberColors = [mint, tangerine];

function trainingColor(color?: string | null) {
  if (!color) return mint;
  // Map the retired palette to the closest of the two booking choices.
  return [
    tangerine,
    "#DC2626",
    "#EA580C",
    "#D97706",
    "#CA8A04",
    "#DB2777",
    "#E11D48",
    "#92400E",
  ].includes(color)
    ? tangerine
    : mint;
}

function addDays(day: string, offset: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
const studioSessionMinutes = 60;
function nextMonth(day: string) {
  const date = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0, 12),
  );
  last.setUTCDate(Math.min(last.getUTCDate(), date.getUTCDate()));
  return last.toISOString().slice(0, 10);
}
function useStudioPlanner() {
  const [booking, setBooking] = useState(false);
  const [trialName, setTrialName] = useState<string>();
  const [moving, setMoving] = useState("");
  const [dates, setDates] = useState<string[]>([]);
  const [eventNote, setEventNote] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [weekdays, setWeekdays] = useState<number[]>([]);

  function toggle() {
    setBooking((open) => !open);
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

type StudioToast =
  "saved" | "inviteSent" | "outside" | "full" | "chatRequiresAccount";

export default function StudioScreen() {
  const pathname = usePathname();
  const planner = useStudioPlanner();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [confirmUpcoming, setConfirmUpcoming] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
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
  usePreventRemove(editing, leaveEditing);
  const [toast, setToast] = useState<{ kind: StudioToast }>();
  const { bottom } = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const [pendingAction, setPendingAction] = useState(false);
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
  }>();
  const org = params.org ?? current.data?.id;
  const query = useStudio(org);
  const { t } = useTranslation("settings");
  if (current.isLoading || query.isLoading) return <LoadingScreen />;
  const creatingMember = pathname === "/studio/members/new";
  const listPage =
    pathname === "/studio/members" ||
    (pathname === "/studio" &&
      params.section === "members" &&
      query.data?.manager);
  const paymentClient = query.data?.packages.find(
    (p) => p.id === params.paymentId,
  )?.client;
  const member = query.data?.manager
    ? query.data.clients.find(
        (c) => c.id === (paymentClient ?? params.memberId) && !c.archived,
      )
    : undefined;
  const recordingPayment = pathname.endsWith("/payments/new");
  const viewingPayment = pathname.startsWith("/studio/payments/");
  const paymentPage = recordingPayment || viewingPayment;
  const paymentCredits = [1, 8, 12].find(
    (size) => String(size) === params.credits,
  );
  const membersPage = pathname.startsWith("/studio/members");
  const showPlanner =
    query.data?.manager &&
    !membersPage &&
    !paymentPage &&
    params.section !== "members";
  const hasUpcoming =
    !!member &&
    query.data?.sessions.some(
      (session) =>
        session.status === "booked" &&
        Date.parse(session.starts) > Date.now() &&
        (session.client === member.id ||
          query.data?.packages.some(
            (pack) => pack.id === session.package && pack.client === member.id,
          )),
    );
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
        setConfirmUpcoming(true);
        return;
      }
      if (error) throw error;
      if (action !== "chat") {
        await query.refetch();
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
  const renderScreen = (
    children: ReactNode,
    saveAction?: ReactNode,
    saving = false,
  ) => (
    <View className="min-h-0 flex-1">
      <Screen
        hideWebScrollIndicator={pathname === "/studio"}
        floatingAction={
          showPlanner ? (
            <FloatingAction
              label={t(
                planner.booking ? "common:actions.close" : "studio.plan",
              )}
              icon={planner.booking ? X : CalendarDays}
              onPress={planner.toggle}
            />
          ) : (
            !paymentPage &&
            member &&
            !editing && (
              <FloatingAction
                label={t("common:orgs.chat")}
                icon={MessageCircle}
                loading={pendingAction}
                onPress={() => void memberAction("chat")}
              />
            )
          )
        }
        footer={
          query.data?.manager && !member && !paymentPage && !creatingMember ? (
            <BottomNav />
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
                    : editing
                      ? t("studio.editingMember")
                      : (member?.name ??
                        (membersPage ? t("studio.memberList") : "SLAWKA"))
            }
            showBack={pathname !== "/studio" && pathname !== "/studio/members"}
            showProfile={!editing && !paymentPage && !listPage && !membersPage}
            actions={
              listPage && query.data?.manager ? (
                <HeaderAccountActions
                  action={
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
                query.data?.manager ? (
                <Button
                  size="sm"
                  variant="default"
                  onPress={() => setEditing(true)}
                >
                  <Pencil
                    size={18}
                    color={palette[scheme].primaryForeground}
                    aria-hidden
                  />
                  <Text>{t("common:actions.edit")}</Text>
                </Button>
              ) : recordingPayment || (viewingPayment && editing) ? (
                saveAction
              ) : paymentPage ? undefined : showPlanner && planner.booking ? (
                saveAction
              ) : editing ? (
                <View className="flex-row items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={saving}
                    onPress={leaveEditing}
                  >
                    <Text>{t("common:actions.cancel")}</Text>
                  </Button>
                  {saveAction}
                </View>
              ) : (
                member && (
                  <DetailActionMenu
                    actions={[
                      {
                        label: t("common:actions.edit"),
                        icon: Pencil,
                        onPress: () => setEditing(true),
                      },
                      {
                        label: t("common:actions.delete"),
                        icon: Trash2,
                        danger: true,
                        disabled: pendingAction,
                        confirm: t(
                          hasUpcoming
                            ? "studio.confirmDeleteUpcoming"
                            : "studio.confirmDeleteMember",
                        ),
                        onPress: () =>
                          void memberAction(
                            hasUpcoming ? "delete_confirmed" : "delete",
                          ),
                      },
                    ]}
                  />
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
          message={t("studio.confirmDiscardMember")}
          cancelLabel={t("common:no")}
          confirmLabel={t("common:yes")}
          variant="default"
          onCancel={() => setDiscardOpen(false)}
          onConfirm={finishEditing}
        />
      )}
      {confirmUpcoming && (
        <ConfirmDialog
          message={t("studio.confirmDeleteUpcoming")}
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
                : query.data?.manager && !member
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
      key={JSON.stringify([member?.id ?? org, pathname, editing])}
      editing={editing}
      onDirty={setDirty}
      onSavingEdit={setSavingEdit}
      onMemberSaved={finishEditing}
      renderScreen={renderScreen}
      planner={planner}
      member={member}
      paymentPrice={recordingPayment ? params.amount : undefined}
      paymentCredits={paymentCredits}
      viewedPaymentId={params.paymentId}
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
  renderScreen,
  member,
  initialTab,
  editing,
  onDirty,
  onSavingEdit,
  onMemberSaved,
  planner,
}: {
  org: string;
  member?: Client;
  paymentPrice?: string;
  paymentCredits?: number;
  viewedPaymentId?: string;
  renderScreen: (
    children: ReactNode,
    saveAction?: ReactNode,
    saving?: boolean,
  ) => ReactNode;
  initialTab: string;
  editing: boolean;
  onDirty: (dirty: boolean) => void;
  onSavingEdit: (saving: boolean) => void;
  onMemberSaved: () => void;
  planner: ReturnType<typeof useStudioPlanner>;
  studio: Studio;
  refresh: () => Promise<unknown>;
  onToast: (kind: StudioToast) => void;
}) {
  const { t, i18n } = useTranslation("settings");
  const label = (key: string) => t("studio." + key);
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
  const [color, setColor] = useState<string | null>(null);
  const [credits, setCredits] = useState(
      existingPayment?.credits ?? paymentCredits ?? packageCredits ?? 8,
    ),
    [price, setPrice] = useState<string | undefined>(
      existingPayment ? String(existingPayment.price) : paymentPrice,
    );
  const [paid, setPaid] = useState(() => existingPayment?.paid ?? today()),
    [expires, setExpires] = useState(
      () => existingPayment?.expires ?? nextMonth(today()),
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
  const [noteSessionId, setNoteSessionId] = useState<string>();
  const [noteDraft, setNoteDraft] = useState("");
  const { height } = useWindowDimensions();

  useEffect(() => {
    if (booking) return;
    setClient(member?.id ?? "");
    setPackageId("");
    setColor(null);
    setTime("09:00");
    setMessage("");
  }, [booking, member?.id]);
  const [packageId, setPackageId] = useState("");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const mail = useSendInviteEmail();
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
      variant={key === "addClient" ? "default" : "outline"}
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
    setColor(c ? trainingColor(c.color) : null);
    setDates([]);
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
      if (action === "invite")
        await mail.mutateAsync({
          token: data,
          redirectBase: Linking.createURL(""),
        });
      await refresh();
      after?.(data);
      onToast(action === "invite" ? "inviteSent" : "saved");
    } catch (error) {
      const reason = (error as { message?: string }).message ?? "";
      const key = (
        {
          "studio full": "full",
          "outside package": "outside",
          "insufficient credits": "insufficient",
          "client overlap": "overlap",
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
        expires !== existingPayment.expires ||
        Number(opening) !== existingPayment.opening_used
      : !!member &&
        editing &&
        (name !== member.name ||
          phone !== member.phone ||
          note !== (member.note ?? "") ||
          credits !== (packageCredits ?? 8) ||
          !validPrice ||
          customPrice !== (agreedPrice(credits) ?? null) ||
          email !== "");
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
        expires,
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
    if (!member || busy || !name.trim() || !phone.trim() || !validPrice) return;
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
        },
      });
      if (error) throw error;
      await refresh();
      onMemberSaved();
      onToast("saved");
    } catch {
      setMessage(label("failed"));
    } finally {
      setBusy(false);
      onSavingEdit(false);
    }
  }

  async function cancelOwnSession(sessionId: string) {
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
      dividers
      value={client}
      options={studio.clients
        .filter((c) => !c.archived)
        .map((c) => ({ value: c.id, label: c.name }))}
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
  const noteSession = studio.sessions.find(
    (session) => session.id === noteSessionId,
  );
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
  const attendeeName = (session: Session) =>
    session.trial_name ?? sessionClient(session)?.name;

  function openDay(date: string) {
    setWeekStart(date);
    setDay(date);
  }

  function renderSession(session: Session) {
    const client = sessionClient(session);
    const attendee = attendeeName(session);
    if (!attendee) return null;
    const booked = session.status === "booked" && !client?.archived;
    const upcoming = booked && Date.parse(session.starts) > Date.now();
    const args = {
      client: client?.id ?? null,
      package: session.package,
      session: session.id,
    };
    return (
      <View
        key={session.id}
        className="flex-row items-center gap-3 rounded-xl px-3 py-2"
        style={{ backgroundColor: trainingColor(client?.color) }}
      >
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
          <Text className="text-zinc-800">
            {clock(session.starts)} · {label(session.status)}
            {session.trial_name ? ` · ${label("trialBadge")}` : ""}
          </Text>
          {!!session.note && (
            <Text wrapLongWords className="text-zinc-900">
              {session.note}
            </Text>
          )}
        </View>
        <DetailActionMenu
          iconColor="#27272a"
          actions={[
            studio.manager &&
              upcoming &&
              !session.note?.trim() && {
                label: label("addSessionNote"),
                icon: Pencil,
                disabled: busy,
                onPress: () => {
                  setPreviewId(undefined);
                  setNoteDraft("");
                  setNoteSessionId(session.id);
                },
              },
            studio.manager &&
              booked && {
                label: label("move"),
                icon: CalendarClock,
                disabled: busy,
                onPress: () => {
                  setPreviewId(undefined);
                  choose(client);
                  setPackageId(session.package ?? "unpaid");
                  setTrialName(session.trial_name ?? undefined);
                  setBooking(true);
                  setMoving(session.id);
                  setDates([dateOf(session.starts)]);
                  setTime(clock(session.starts));
                  setEventNote(session.note ?? "");
                },
              },
            studio.manager &&
              booked && {
                label: label("held"),
                icon: CheckCheck,
                disabled: busy,
                onPress: () =>
                  void run(session.package ? "held" : "standalone_held", args),
              },
            (studio.manager ? booked : upcoming) && {
              label: label("cancel"),
              icon: X,
              danger: true,
              disabled: busy,
              confirm: label("confirmCancelSession"),
              onPress: () =>
                studio.manager
                  ? void run(
                      session.package ? "cancelled" : "standalone_cancelled",
                      args,
                    )
                  : void cancelOwnSession(session.id),
            },
          ]}
        />
      </View>
    );
  }
  const locale = i18n.language;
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
              setExpires(nextMonth(value));
            }}
          />
          <StudioDateField
            label={label("expires")}
            value={expires}
            minDate={paid}
            onChange={(value) => {
              if (value > paid) setExpires(value);
            }}
          />
          {field("opening", opening, setOpening)}
        </Card>
      )}
      {(tab === "members" || tab === "newMember") && (
        <>
          {studio.manager && (tab === "newMember" || editing) && (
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
                  !name.trim() || !phone.trim(),
                )}
            </Card>
          )}
          {member && !editing && reminderPackage && (
            <Card>
              <CardTitle divided>{label("renewalReminder")}</CardTitle>
              <StudioDateField
                label={label("renewalReminderDate")}
                value={
                  reminderPackage.owner_reminder_on ??
                  nextMonth(reminderPackage.paid)
                }
                onChange={(date) =>
                  void run("renewal_reminder", { id: reminderPackage.id, date })
                }
              />
            </Card>
          )}
          {member && !editing && (
            <Card>
              <CardTitle divided>{label("autoRenew")}</CardTitle>
              <Text>{label(member.auto_renew ? "renewOn" : "renewOff")}</Text>
              {button(
                member.auto_renew ? "stopRenew" : "startRenew",
                () =>
                  void run("set_auto_renew", { enabled: !member.auto_renew }),
              )}
            </Card>
          )}
          {member && !editing && (
            <Card>
              <CardTitle divided className="text-xl">
                {label("memberDetails")}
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
              {packageCredits && (
                <>
                  <ReadOnlyField
                    label={label("packageType")}
                    value={label(`packageType${packageCredits}`)}
                  />
                  <ReadOnlyField
                    label={label("payment")}
                    value={formatAmount(packagePrice(packageCredits))}
                  />
                </>
              )}
              <ReadOnlyField label={label("name")} value={member.name} />
              <ReadOnlyField label={label("phone")} value={member.phone} />
              <ReadOnlyField label={label("note")} value={member.note || "—"} />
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
                      label={c.name}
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
          {member && studio.manager && editing && (
            <>
              <Card>
                <CardTitle divided className="text-xl">
                  {label("packageSettings")}
                </CardTitle>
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
              </Card>
            </>
          )}
          {member &&
            !editing &&
            studio.sessions.some(
              (session) =>
                session.client === member.id ||
                packs.some((pack) => pack.id === session.package),
            ) && (
              <Card>
                <CardTitle divided className="text-xl">
                  {label("sessionHistory")}
                </CardTitle>
                <View className="flex-row items-center gap-3">
                  <Text variant="label" className="min-w-0 flex-1">
                    {label("sessionDateTime")}
                  </Text>
                  <Text variant="label">{label("sessionStatus")}</Text>
                </View>
                <CardRows>
                  {studio.sessions
                    .filter(
                      (session) =>
                        session.client === member.id ||
                        packs.some((pack) => pack.id === session.package),
                    )
                    .map((session) => (
                      <View
                        key={session.id}
                        className="flex-row items-start gap-3 py-1"
                      >
                        <Text className="min-w-0 flex-1">
                          {formatStudioDate(dateOf(session.starts))} ·{" "}
                          {clock(session.starts)}
                        </Text>
                        <Text
                          variant="muted"
                          className="max-w-[45%] shrink text-right"
                          wrapLongWords
                        >
                          {label(session.status)}
                        </Text>
                      </View>
                    ))}
                </CardRows>
              </Card>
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
                {member && editing && (
                  <Button
                    variant="outline"
                    size="sm"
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
                    <Plus size={18} color={colors.foreground} aria-hidden />
                    <Text>{label("record")}</Text>
                  </Button>
                )}
              </CardHeader>
              <CardRows>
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
              {!paymentRecords.length && (
                <Text variant="muted">{label("noPayments")}</Text>
              )}
            </Card>
          )}
          {member && studio.manager && editing && !member.linked && (
            <Card>
              <CardTitle divided className="text-xl">
                {label("studioInvitation")}
              </CardTitle>
              {field("email", email, setEmail)}
              {button(
                "invite",
                () => void run("invite", { email }),
                !email.includes("@"),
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
                  value={formatStudioDate(p.expires)}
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
                    <Text>{Number(date.slice(-2))}</Text>
                  </Button>
                ))}
              </View>
              <Text variant="label">{formatStudioDate(day)}</Text>
            </View>
          ) : (
            <View className="gap-2">
              {booking && selected && (
                <Text
                  wrapLongWords
                  accessibilityLiveRegion="polite"
                  className="text-right font-semibold"
                >
                  {t("studio.chooseSessionFor", { name: selected.name })}
                </Text>
              )}
              <Calendar
                key={scheme + locale + String(booking)}
                current={month + "-01"}
                minDate={booking ? todayDate : undefined}
                disableAllTouchEventsForDisabledDays={booking}
                firstDay={1}
                markedDates={marks}
                dayComponent={
                  booking
                    ? undefined
                    : ({ date }) => {
                        if (!date) return null;
                        const day = date.dateString;
                        const sessions = (sessionsByDay.get(day) ?? []).filter(
                          (session) =>
                            session.status === "booked" &&
                            Date.parse(session.starts) > Date.now(),
                        );
                        return (
                          <View
                            className="w-full flex-1 gap-1 border border-border px-0.5 pb-1"
                            style={{
                              minHeight: Math.max(
                                72,
                                Math.floor((height - 245) / 6),
                              ),
                            }}
                          >
                            <Pressable
                              className="absolute inset-0 items-center pt-1"
                              role="button"
                              aria-label={formatStudioDate(day)}
                              onPress={() => openDay(day)}
                            >
                              <Text
                                className={
                                  day === todayDate ? "font-bold" : undefined
                                }
                              >
                                {date.day}
                              </Text>
                            </Pressable>
                            <View pointerEvents="none" className="h-7" />
                            {sessions.map((session) => (
                              <Pressable
                                key={session.id}
                                role="button"
                                className="min-h-9 w-full justify-center rounded px-0.5"
                                style={{
                                  backgroundColor: trainingColor(
                                    sessionClient(session)?.color,
                                  ),
                                }}
                                aria-label={`${attendeeName(session)}, ${clock(session.starts)}`}
                                onPress={() => setPreviewId(session.id)}
                              >
                                <Text
                                  numberOfLines={1}
                                  className="text-xs font-semibold text-zinc-900"
                                >
                                  {attendeeName(session)}
                                </Text>
                                <Text className="text-xs text-zinc-900">
                                  {clock(session.starts)}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        );
                      }
                }
                theme={{
                  calendarBackground: colors.background,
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
                onDayPress={(d) => {
                  if (booking && d.dateString < today()) return;
                  if (recurring) {
                    setStartDate(d.dateString);
                    return;
                  }
                  setDates((prev) => {
                    if (!booking || moving || trial) return [d.dateString];
                    if (prev.includes(d.dateString))
                      return prev.filter((day) => day !== d.dateString);
                    if (prev.length >= available) return prev;
                    return [...prev, d.dateString];
                  });
                }}
              />
            </View>
          )}
          {booking && studio.manager ? (
            <Card>
              <CardTitle divided className="text-xl">
                {label(moving ? "move" : trial ? "planTrial" : "plan")}
              </CardTitle>
              {trial ? (
                field("trialName", trialName, setTrialName)
              ) : (
                <>
                  <View className="gap-2">
                    <Text variant="label">
                      {label(moving ? "client" : "chooseClient")}
                    </Text>
                    {moving ? <Text>{selected?.name}</Text> : picker}
                  </View>
                  {selected && (
                    <View className="gap-1">
                      <Text variant="label">{label("memberColor")}</Text>
                      <AnchoredMenu
                        renderTrigger={({ open, onPress }) => (
                          <Button
                            variant="outline"
                            aria-label={label("memberColor")}
                            aria-expanded={open}
                            contentClassName="flex-1"
                            onPress={onPress}
                          >
                            {color && (
                              <View
                                className="h-5 w-5 rounded-full"
                                style={{ backgroundColor: color }}
                              />
                            )}
                            <Text className="flex-1">
                              {color
                                ? label(color === mint ? "mint" : "tangerine")
                                : label("chooseColor")}
                            </Text>
                            <ChevronDown size={18} color={colors.foreground} />
                          </Button>
                        )}
                      >
                        {(close) => (
                          <View className="flex-row flex-wrap">
                            {memberColors.map((swatch) => (
                              <Button
                                key={swatch}
                                size="icon"
                                variant="ghost"
                                aria-label={label(
                                  swatch === mint ? "mint" : "tangerine",
                                )}
                                accessibilityState={{
                                  selected: color === swatch,
                                }}
                                onPress={() => {
                                  setColor(swatch);
                                  close();
                                }}
                              >
                                <View
                                  className="h-6 w-6 items-center justify-center rounded-full"
                                  style={{ backgroundColor: swatch }}
                                >
                                  {color === swatch && (
                                    <Check size={18} color="white" />
                                  )}
                                </View>
                              </Button>
                            ))}
                          </View>
                        )}
                      </AnchoredMenu>
                    </View>
                  )}
                  {!moving && (
                    <View className="gap-2">
                      <Text variant="label">{label("package")}</Text>
                      <ChoiceDropdown
                        required
                        label={label("package")}
                        value={packageId}
                        onChange={(v) => {
                          if ((v ?? "") !== packageId) setDates([]);
                          setWeekdays([]);
                          setPackageId(v ?? "");
                        }}
                        options={[
                          ...packs.map((p) => ({
                            value: p.id,
                            label: label(`packageType${p.credits}`),
                          })),
                          { value: "unpaid", label: label("unpaidBooking") },
                        ]}
                      />
                      {selectedPackage && (
                        <Text variant="muted">
                          {t("studio.remainingSessions", {
                            count: Math.max(
                              0,
                              available - requestedDates.length,
                            ),
                          })}
                        </Text>
                      )}
                    </View>
                  )}
                  {!moving && selectedPackage && (
                    <>
                      <StudioDateField
                        label={label("bookingStart")}
                        minDate={todayDate}
                        value={startDate}
                        onChange={setStartDate}
                      />
                      <View className="gap-2">
                        <Text variant="label">{label("weekdays")}</Text>
                        <ChoiceDropdown<number>
                          multiple
                          label={label("weekdays")}
                          placeholder={label("chooseWeekdays")}
                          value={weekdays}
                          options={[1, 2, 3, 4, 5, 6, 0].map((value) => ({
                            value,
                            label:
                              LocaleConfig.locales[locale]!.dayNames[value]!,
                          }))}
                          onChange={setWeekdays}
                        />
                      </View>
                    </>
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
            </Card>
          ) : (
            <>
              {day && (
                <View className="flex-row flex-wrap gap-2">
                  {studio.manager &&
                    day >= todayDate &&
                    button("planTrial", () => {
                      choose();
                      setTrialName("");
                      setMoving("");
                      setBooking(true);
                      setDates([day]);
                      setTime("09:00");
                      setEventNote("");
                    })}
                </View>
              )}
              {day && (
                <View {...daySwipe.panHandlers} className="gap-4">
                  {!sessionsByDay.get(day)?.length && (
                    <Text variant="muted">{label("noSessionsOnDay")}</Text>
                  )}
                  {sessionsByDay.get(day)?.map(renderSession)}
                </View>
              )}
            </>
          )}
        </>
      )}
      {preview && (
        <Dialog
          title={label("trainingPreview")}
          closeLabel={t("common:actions.close")}
          onClose={() => setPreviewId(undefined)}
          contentClassName="gap-4 p-4"
        >
          <ReadOnlyField
            label={label("sessionDateTime")}
            value={`${formatStudioDate(dateOf(preview.starts))} · ${clock(preview.starts)}`}
          />
          <ReadOnlyField
            label={label("sessionDuration")}
            value={t("studio.durationMinutes", { count: preview.minutes })}
          />
          {renderSession(preview)}
        </Dialog>
      )}
      {noteSession && (
        <Dialog
          title={label("addSessionNote")}
          closeLabel={t("common:actions.close")}
          onClose={() => setNoteSessionId(undefined)}
          contentClassName="p-4"
          footer={
            <Button
              loading={busy}
              disabled={!noteDraft.trim() || noteDraft.trim().length > 2000}
              onPress={() =>
                void run(
                  "session_note",
                  { session: noteSession.id, note: noteDraft },
                  () => setNoteSessionId(undefined),
                )
              }
            >
              <Text>{label("save")}</Text>
            </Button>
          }
        >
          {field("eventNote", noteDraft, setNoteDraft, true)}
          {!!message && <Text role="alert">{message}</Text>}
        </Dialog>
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
        size="sm"
        className="rounded-full bg-white"
        loading={busy}
        disabled={
          busy ||
          !validPrice ||
          (price !== undefined && !priceDraft) ||
          expires <= paid ||
          !/^\d+$/.test(opening) ||
          Number(opening) > credits
        }
        onPress={() =>
          viewedPaymentId ? savePayment() : setConfirmPayment(true)
        }
      >
        <Text className="text-black">
          {label(viewedPaymentId ? "save" : "recordAction")}
        </Text>
      </Button>
    ) : editing && member ? (
      <Button
        size="sm"
        className="rounded-full bg-white"
        loading={busy}
        disabled={!name.trim() || !phone.trim() || !validPrice}
        onPress={() => void saveMember()}
      >
        <Text className="text-black">{label("save")}</Text>
      </Button>
    ) : tab === "calendar" && booking && studio.manager ? (
      <Button
        size="sm"
        className="rounded-full bg-white"
        loading={busy}
        disabled={
          (trial
            ? !trialName.trim() || trialName.trim().length > 100
            : !client || !packageId) ||
          !requestedDates.length ||
          requestedDates.some((day) => day < todayDate) ||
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
              color: trial ? null : color,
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
              setTrialName(undefined);
              setMoving("");
              setDates([]);
              setWeekdays([]);
              setStartDate(today());
            },
          )
        }
      >
        <Text className="text-black">{label("save")}</Text>
      </Button>
    ) : undefined,
    busy,
  );
}
