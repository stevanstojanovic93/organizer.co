import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";
import { CalendarClock, Check, CheckCheck, CircleCheck, CircleX } from "lucide-react-native";
import { Button, Card, CardHeader, CardRows, CardTitle, Text, palette } from "@organizer/ui";
import { ChoiceDropdown } from "@/components/choice-dropdown";
import { Dialog } from "@/components/dialog";
import type { Session } from "@/lib/studio";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/providers/theme-provider";

export function StudioTrainingHistory({
  org,
  memberId,
  sessions,
  defaultCredits,
  formatStart,
  onPaid,
}: {
  org: string;
  memberId: string;
  sessions: Session[];
  defaultCredits?: number | null;
  formatStart: (starts: string) => string;
  onPaid: () => Promise<void>;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const statuses = {
    held: { icon: CircleCheck, color: colors.featureForeground },
    cancelled: { icon: CircleX, color: colors.destructive },
    booked: { icon: CalendarClock, color: colors.mutedForeground },
  };
  const [selected, setSelected] = useState<string[]>([]);
  const [paymentCredits, setPaymentCredits] = useState<number>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const eligible = sessions.filter((session) => !session.package && session.status !== "cancelled");
  const ids = selected.filter((id) => eligible.some((session) => session.id === id));
  const options = [1, 8, 12].filter((size) => size >= ids.length);

  function toggle(id: string) {
    setSelected(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  async function confirmPayment() {
    if (pending || !paymentCredits || !ids.length) return;
    setPending(true);
    setFailed(false);
    try {
      const { error } = await supabase.rpc("mark_studio_sessions_paid", {
        p_org: org,
        p_client: memberId,
        p_sessions: ids,
        p_credits: paymentCredits,
      });
      if (error) throw error;
      setSelected([]);
      setPaymentCredits(undefined);
      await onPaid();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  if (!sessions.length) return null;

  return (
    <Card>
      <CardHeader divided className="min-h-[57px] flex-row items-center justify-between gap-3">
        <CardTitle className="flex-1 text-xl">{t("studio.sessionHistory")}</CardTitle>
        {ids.length > 0 && (
          <Button
            aria-label={t("studio.markSelectedPaid", { count: ids.length })}
            onPress={() => {
              setFailed(false);
              setPaymentCredits(options.find((size) => size === defaultCredits) ?? options[0]);
            }}
          >
            <CheckCheck size={18} color={palette[scheme].primaryForeground} aria-hidden />
            <Text className="tabular-nums">{ids.length}</Text>
          </Button>
        )}
      </CardHeader>
      <View className="flex-row items-center gap-2">
        <Text variant="label" className="min-w-0 flex-1">{t("studio.sessionDateTime")}</Text>
        <Text variant="label" className="w-14 text-center">{t("studio.sessionStatus")}</Text>
        <Text variant="label" className="w-12 text-center">{t("studio.sessionPaid")}</Text>
      </View>
      <ScrollView
        nestedScrollEnabled
        showsVerticalScrollIndicator={Platform.OS !== "web"}
        className="max-h-[224px]"
        accessibilityLabel={t("studio.sessionHistory")}
      >
        <CardRows className="gap-0">
          {sessions.map((session) => {
            const paid = !!session.package;
            const checked = paid || ids.includes(session.id);
            const readOnly = paid || session.status === "cancelled";
            const date = formatStart(session.starts);
            const { icon: StatusIcon, color } = statuses[session.status];
            return (
              <View key={session.id} className="min-h-11 flex-row items-center gap-2">
                <Text className="min-w-0 flex-1">{date}</Text>
                <View
                  accessibilityRole="image"
                  accessibilityLabel={t(`studio.${session.status}`)}
                  className="w-14 items-center"
                >
                  <StatusIcon size={18} color={color} aria-hidden />
                </View>
                <Pressable
                  role="checkbox"
                  aria-label={readOnly ? `${t("studio.sessionPaid")} · ${date}` : t("studio.selectUnpaidSession", { date })}
                  aria-checked={checked}
                  disabled={readOnly || pending || (!checked && ids.length >= 12)}
                  onPress={() => toggle(session.id)}
                  className="min-h-11 w-12 items-center justify-center"
                >
                  <View className={`h-4 w-4 items-center justify-center rounded border ${checked ? "border-primary bg-primary" : "border-muted-foreground"}`}>
                    {checked && <Check size={12} color={palette[scheme].primaryForeground} aria-hidden />}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </CardRows>
      </ScrollView>
      {paymentCredits !== undefined && ids.length > 0 && (
        <Dialog
          presentation="bottom"
          title={t("studio.markPaidTitle")}
          closeLabel={t("common:actions.close")}
          onClose={() => { if (!pending) setPaymentCredits(undefined); }}
          contentClassName="gap-6 p-5"
          footer={
            <Button loading={pending} disabled={pending} onPress={() => void confirmPayment()}>
              <Text>{t("studio.markPaidTitle")}</Text>
            </Button>
          }
        >
          <View className="gap-2">
            <Text variant="label">{t("studio.packageType")}</Text>
            <ChoiceDropdown<number>
              required
              label={t("studio.packageType")}
              value={paymentCredits}
              options={options.map((value) => ({ value, label: t(`studio.packageType${value}`) }))}
              onChange={(value) => { if (value !== undefined) setPaymentCredits(value); }}
            />
          </View>
          <Text variant="muted" wrapLongWords>{t("studio.markPaidHelp")}</Text>
          {failed && <Text role="alert">{t("studio.failed")}</Text>}
        </Dialog>
      )}
    </Card>
  );
}
