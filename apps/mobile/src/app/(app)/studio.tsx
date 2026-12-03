import { ReadOnlyField } from "@/components/read-only-field";
import i18nInstance from "@/lib/i18n";
import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { randomUUID } from "expo-crypto";
import { Calendar, LocaleConfig } from "react-native-calendars";
import { useTranslation } from "react-i18next";
import type { Json } from "@organizer/schemas";
import {
  Button,
  Card,
  CardRows,
  CardTitle,
  Input,
  Text,
  palette,
} from "@organizer/ui";
import { UserRound } from "lucide-react-native";
import { NavigationRow } from "@/components/navigation-card";
import { Screen } from "@/components/screen";
import { SubHeader } from "@/components/main-screen";
import { ChoiceDropdown } from "@/components/choice-dropdown";
import { LoadingScreen } from "@/components/loading-screen";
import { useMyOrg } from "@/lib/org";
import { useSendInviteEmail } from "@/lib/admin";
import { studioDate, useStudio, type Client, type Studio } from "@/lib/studio";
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
function nextMonth(day: string) {
  const date = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0, 12),
  );
  last.setUTCDate(Math.min(last.getUTCDate(), date.getUTCDate()));
  return last.toISOString().slice(0, 10);
}
export default function StudioScreen() {
  const current = useMyOrg();
  const params = useLocalSearchParams<{
    org?: string;
    memberId?: string;
    section?: string;
  }>();
  const org = params.org ?? current.data?.id;
  const query = useStudio(org);
  const { t } = useTranslation("settings");
  if (current.isLoading || query.isLoading) return <LoadingScreen />;
  const member = query.data?.manager
    ? query.data.clients.find((c) => c.id === params.memberId)
    : undefined;
  return (
    <Screen
      header={
        <SubHeader
          title={member?.name ?? "SLAWKA"}
          fallback={
            params.memberId
              ? { pathname: "/studio", params: { org, section: "members" } }
              : "/profile"
          }
        />
      }
    >
      {org && query.data && (!params.memberId || member) ? (
        <Workspace
          key={member?.id ?? org}
          member={member}
          initialTab={
            member || params.section === "members" ? "members" : "calendar"
          }
          org={org}
          studio={query.data}
          refresh={query.refetch}
        />
      ) : (
        <Text>{t("studio.unavailable")}</Text>
      )}
    </Screen>
  );
}
function Workspace({
  org,
  studio,
  refresh,
  member,
  initialTab,
}: {
  org: string;
  member?: Client;
  initialTab: string;
  studio: Studio;
  refresh: () => Promise<unknown>;
}) {
  const { t, i18n } = useTranslation("settings");
  const label = (key: string) => t("studio." + key);
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const [tab, setTab] = useState(initialTab);
  const [client, setClient] = useState(member?.id ?? "");
  const [name, setName] = useState(member?.name ?? ""),
    [phone, setPhone] = useState(member?.phone ?? ""),
    [note, setNote] = useState(member?.note ?? "");
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState(8),
    [price, setPrice] = useState("");
  const [paid, setPaid] = useState(today),
    [expires, setExpires] = useState(() => nextMonth(today())),
    [opening, setOpening] = useState("0");
  const [paymentId, setPaymentId] = useState(randomUUID);
  const [capacity, setCapacity] = useState(String(studio.capacity)),
    [discount, setDiscount] = useState(studio.discount);
  const [month, setMonth] = useState(today().slice(0, 7)),
    [dates, setDates] = useState<string[]>([]);
  const [booking, setBooking] = useState(false),
    [moving, setMoving] = useState("");
  const [time, setTime] = useState("09:00"),
    [minutes, setMinutes] = useState("60"),
    [eventNote, setEventNote] = useState("");
  const [packageId, setPackageId] = useState("");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const mail = useSendInviteEmail();
  const selected = studio.clients.find((c) => c.id === client);
  const packs = studio.packages.filter((p) => p.client === client);
  const opts = (values: number[]) =>
    values.map((value) => ({ value, label: String(value) }));
  const field = (key: string, value: string, change: (v: string) => void) => (
    <View className="gap-1">
      <Text variant="label">{label(key)}</Text>
      <Input aria-label={label(key)} value={value} onChangeText={change} />
    </View>
  );
  const button = (key: string, press: () => void, disabled = false) => (
    <Button variant="outline" onPress={press} disabled={busy || disabled}>
      <Text>{label(key)}</Text>
    </Button>
  );
  function choose(c?: Client) {
    setClient(c?.id ?? "");
    setName(c?.name ?? "");
    setPhone(c?.phone ?? "");
    setNote(c?.note ?? "");
    setEmail("");
    setPrice("");
    setPackageId(studio.packages.find((p) => p.client === c?.id)?.id ?? "");
    setPaymentId(randomUUID());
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
      setMessage(label("saved"));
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
      setMessage(label(key ?? "failed"));
    } finally {
      setBusy(false);
    }
  }
  const priceFor =
    studio.prices.find((p) => p.client === client && p.credits === credits)
      ?.price ??
    ({ 1: 1800, 8: 11000, 12: 13000 }[credits as 1 | 8 | 12] *
      (100 - studio.discount)) /
      100;
  const picker = (
    <ChoiceDropdown
      label={label("client")}
      value={client}
      options={studio.clients.map((c) => ({ value: c.id, label: c.name }))}
      onChange={(id) => choose(studio.clients.find((c) => c.id === id))}
    />
  );
  const dateOf = (value: string) => studioDate(new Date(value));
  const clock = (value: string) =>
    new Date(value).toLocaleTimeString("sr-Latn", {
      timeZone: "Europe/Belgrade",
      hour: "2-digit",
      minute: "2-digit",
    });
  const marks: Record<string, { marked?: boolean; selected?: boolean }> = {};
  for (const s of studio.sessions)
    if (s.status !== "cancelled") marks[dateOf(s.starts)] = { marked: true };
  for (const day of dates) marks[day] = { ...marks[day], selected: true };
  const locale = i18n.language;
  return (
    <>
      {!member && (
        <>
          <Text variant="label">{label("section")}</Text>
          <ChoiceDropdown
            required
            label={label("section")}
            value={tab}
            onChange={(v) => {
              if (v) {
                choose();
                setBooking(false);
                setTab(v);
                setMessage("");
              }
            }}
            options={(studio.manager
              ? ["calendar", "members", "settings"]
              : ["calendar", "members"]
            ).map((value) => ({ value, label: label(value) }))}
          />
        </>
      )}
      {tab === "settings" && studio.manager && (
        <Card>
          {field("capacity", capacity, setCapacity)}
          <>
            <Text variant="label">{label("discount")}</Text>
            <ChoiceDropdown
              required
              label={label("discount")}
              value={discount}
              options={opts([0, 10, 15])}
              onChange={(v) => setDiscount(v ?? 0)}
            />
          </>
          {button("save", () => void run("settings", { capacity, discount }))}
        </Card>
      )}
      {tab === "members" && (
        <>
          {studio.manager && (
            <Card>
              <Text variant="h3">
                {label(member ? "memberDetails" : "newClient")}
              </Text>
              {field("name", name, setName)}
              {field("phone", phone, setPhone)}
              {field("note", note, setNote)}
              {button(
                member ? "save" : "newClient",
                () =>
                  void run(
                    "client",
                    { client: member?.id ?? null, name, phone, note },
                    () => {
                      if (!member) choose();
                    },
                  ),
                !name.trim() || !phone.trim(),
              )}
            </Card>
          )}
          {studio.manager && !member && (
            <Card>
              <CardTitle divided className="text-xl">
                {label("memberList")}
              </CardTitle>
              <CardRows>
                {studio.clients.map((c) => (
                  <NavigationRow
                    key={c.id}
                    icon={UserRound}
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
          {member && studio.manager && (
            <>
              <Card>
                <CardTitle divided className="text-xl">
                  {label("packageSettings")}
                </CardTitle>
                {!member.linked && (
                  <>
                    {field("email", email, setEmail)}
                    {button(
                      "invite",
                      () => void run("invite", { email }),
                      !email.includes("@"),
                    )}
                  </>
                )}
                <>
                  <Text variant="label">{label("credits")}</Text>
                  <ChoiceDropdown
                    required
                    label={label("credits")}
                    value={credits}
                    options={opts([1, 8, 12])}
                    onChange={(v) => {
                      setCredits(v ?? 8);
                      setPrice("");
                    }}
                  />
                </>
                {field("override", price, setPrice)}
                {button(
                  "savePrice",
                  () => void run("price", { credits, price: price || null }),
                )}
              </Card>
              <Card>
                <CardTitle divided className="text-xl">
                  {label("record")}
                </CardTitle>
                <ReadOnlyField
                  label={label("payment")}
                  value={`${priceFor} RSD`}
                />
                {field("paid", paid, (v) => {
                  setPaid(v);
                  setExpires(nextMonth(v));
                })}
                {field("expires", expires, setExpires)}
                {field("opening", opening, setOpening)}
                {button(
                  "record",
                  () =>
                    void run(
                      "payment",
                      {
                        id: paymentId,
                        credits,
                        paid,
                        expires,
                        opening_used: opening,
                      },
                      () => setPaymentId(randomUUID()),
                    ),
                )}
              </Card>
            </>
          )}
          {studio.packages
            .filter((p) => !studio.manager || p.client === member?.id)
            .map((p) => {
              const rows = studio.sessions.filter((s) => s.package === p.id);
              const held =
                p.opening_used + rows.filter((s) => s.status === "held").length;
              const booked = rows.filter((s) => s.status === "booked").length;
              return (
                <Card key={p.id}>
                  <CardTitle divided className="text-xl">
                    {label("recordedPayment")}
                  </CardTitle>
                  <ReadOnlyField
                    label={label("credits")}
                    value={String(p.credits)}
                  />
                  <ReadOnlyField
                    label={label("payment")}
                    value={`${p.price} RSD`}
                  />
                  <ReadOnlyField label={label("paid")} value={p.paid} />
                  <ReadOnlyField label={label("expires")} value={p.expires} />
                  <ReadOnlyField label={label("held")} value={String(held)} />
                  <ReadOnlyField
                    label={label("booked")}
                    value={String(booked)}
                  />
                  <ReadOnlyField
                    label={label("free")}
                    value={String(p.credits - held - booked)}
                  />
                </Card>
              );
            })}
        </>
      )}
      {tab === "calendar" && (
        <>
          {studio.manager &&
            button(booking ? "close" : "plan", () => {
              setBooking(!booking);
              setMoving("");
              setDates([]);
              setEventNote("");
            })}
          <Calendar
            key={scheme + locale}
            current={month + "-01"}
            firstDay={1}
            markedDates={marks}
            theme={{
              calendarBackground: colors.background,
              dayTextColor: colors.foreground,
              monthTextColor: colors.foreground,
              arrowColor: colors.primary,
              selectedDayBackgroundColor: colors.primary,
              dotColor: colors.primary,
            }}
            onMonthChange={(d) => {
              setMonth(d.dateString.slice(0, 7));
              if (!booking) setDates([]);
            }}
            onDayPress={(d) =>
              setDates((prev) =>
                booking && !moving
                  ? prev.includes(d.dateString)
                    ? prev.filter((v) => v !== d.dateString)
                    : [...prev, d.dateString]
                  : [d.dateString],
              )
            }
          />
          {booking && studio.manager ? (
            <Card>
              <Text variant="label">{label("client")}</Text>
              {moving ? <Text>{selected?.name}</Text> : picker}
              {!moving && (
                <>
                  <Text variant="label">{label("package")}</Text>
                  <ChoiceDropdown
                    required
                    label={label("package")}
                    value={packageId}
                    onChange={(v) => setPackageId(v ?? "")}
                    options={packs.map((p) => ({
                      value: p.id,
                      label: p.paid + " · " + p.credits,
                    }))}
                  />
                </>
              )}
              {!moving && (
                <>
                  <Text variant="label">{label("weekdays")}</Text>
                  <ChoiceDropdown
                    multiple
                    label={label("weekdays")}
                    value={[] as number[]}
                    options={[1, 2, 3, 4, 5, 6, 0].map((value) => ({
                      value,
                      label: LocaleConfig.locales[locale]!.dayNames[value]!,
                    }))}
                    onChange={(values) => {
                      const weekday = values[0];
                      if (weekday === undefined) return;
                      const matching = Array.from(
                        { length: 31 },
                        (_, i) =>
                          new Date(month + "-01T12:00:00Z").getTime() +
                          i * 86400000,
                      )
                        .map((ms) => new Date(ms))
                        .filter(
                          (d) =>
                            d.getUTCDay() === weekday &&
                            d.toISOString().startsWith(month),
                        )
                        .map((d) => d.toISOString().slice(0, 10));
                      setDates((prev) =>
                        matching.every((day) => prev.includes(day))
                          ? prev.filter((day) => !matching.includes(day))
                          : [...new Set([...prev, ...matching])].sort(),
                      );
                    }}
                  />
                </>
              )}
              <Text>
                {label("dates")} · {dates.join(", ")}
              </Text>
              {field("time", time, setTime)}
              {field("minutes", minutes, setMinutes)}
              {field("eventNote", eventNote, setEventNote)}
              {button(
                "save",
                () =>
                  void run(
                    moving ? "move" : "book",
                    {
                      session: moving || null,
                      package: packageId,
                      starts: dates.map((day) => day + " " + time),
                      minutes,
                      note: eventNote,
                    },
                    () => {
                      setBooking(false);
                      setMoving("");
                      setDates([]);
                    },
                  ),
                !packageId ||
                  !dates.length ||
                  !/^([01]\d|2[0-3]):[0-5]\d$/.test(time),
              )}
            </Card>
          ) : (
            <>
              {dates.length > 0 && button("wholeMonth", () => setDates([]))}
              {studio.sessions
                .filter(
                  (s) =>
                    dateOf(s.starts).startsWith(month) &&
                    (!dates.length || dates.includes(dateOf(s.starts))),
                )
                .map((s) => {
                  const p = studio.packages.find(
                    (row) => row.id === s.package,
                  )!;
                  const c = studio.clients.find((row) => row.id === p.client)!;
                  return (
                    <Card key={s.id}>
                      <Text variant="h3">
                        {dateOf(s.starts)} · {clock(s.starts)} · {c.name}
                      </Text>
                      <Text>
                        {label(s.status)} · {s.minutes} {label("minuteUnit")}
                      </Text>
                      {s.note && <Text>{s.note}</Text>}
                      {studio.manager && s.status === "booked" && (
                        <>
                          {button("move", () => {
                            choose(c);
                            setPackageId(p.id);
                            setBooking(true);
                            setMoving(s.id);
                            setDates([dateOf(s.starts)]);
                            setTime(clock(s.starts));
                            setMinutes(String(s.minutes));
                            setEventNote(s.note ?? "");
                          })}
                          {button(
                            "held",
                            () =>
                              void run("held", {
                                client: c.id,
                                package: p.id,
                                session: s.id,
                              }),
                          )}
                          {button(
                            "cancel",
                            () =>
                              void run("cancelled", {
                                client: c.id,
                                package: p.id,
                                session: s.id,
                              }),
                          )}
                        </>
                      )}
                    </Card>
                  );
                })}
            </>
          )}
        </>
      )}
      {!!message && <Text role="alert">{message}</Text>}
    </>
  );
}
