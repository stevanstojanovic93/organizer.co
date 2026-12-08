import { useState } from "react";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { Button, Text, palette } from "@organizer/ui";
import { Dialog } from "@/components/dialog";
import { preferences } from "@/lib/preferences";
import { useStudioRepeatOffers } from "@/lib/studio";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";
import { useTheme } from "@/providers/theme-provider";

export function StudioRepeatOffer({
  org,
  preferredPackage,
  active,
  onBooked,
}: {
  org: string;
  preferredPackage?: string;
  active: boolean;
  onBooked: () => Promise<void>;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { scheme } = useTheme();
  const { session } = useAuth();
  const { data, refetch } = useStudioRepeatOffers(org);
  const dismissalKey = `organizer.studio.repeat.dismissed.${org}.${session?.user.id ?? ""}`;
  const [dismissed, setDismissed] = useState<{ key: string; ids: string }>();
  const [answering, setAnswering] = useState<boolean>();
  const [paidOfferId, setPaidOfferId] = useState<string>();
  const [failure, setFailure] = useState<{ id: string; key: string }>();
  const hiddenIds = (
    dismissed?.key === dismissalKey ? dismissed.ids : preferences.get(dismissalKey) ?? ""
  ).split(",");
  const offer = preferredPackage
    ? data?.find((item) => item.package_id === preferredPackage)
    : data?.find((item) => !hiddenIds.includes(item.package_id));
  const busy = answering !== undefined;
  if (!active || !offer) return null;
  const id = offer.package_id;
  const recordPayment = paidOfferId === id;
  function dismiss() {
    // A single dismissal quiets the current batch. Notifications can still open each offer.
    const ids = data?.map((item) => item.package_id).join(",") ?? "";
    setDismissed({ key: dismissalKey, ids });
    preferences.set(dismissalKey, ids);
    setPaidOfferId(undefined);
    setFailure(undefined);
    if (preferredPackage) router.setParams({ repeatPackage: undefined });
  }

  async function answer(accept: boolean) {
    if (busy) return;
    setAnswering(accept);
    setFailure(undefined);
    try {
      const { data: accepted, error } = await supabase.rpc("answer_studio_repeat_offer", {
        p_org: org,
        p_package: id,
        p_accept: accept,
        p_record_payment: recordPayment,
      });
      if (error) {
        const key =
          error.message === "outside package"
            ? "repeatScheduleOutside"
            : error.message === "studio full" || error.message === "client overlap"
              ? "repeatScheduleConflict"
              : "failed";
        setFailure({ id, key });
        return;
      }
      dismiss();
      if (accept && accepted) await onBooked();
      await refetch();
    } catch {
      setFailure({ id, key: "failed" });
    } finally {
      setAnswering(undefined);
    }
  }

  return (
    <Dialog
      presentation="bottom"
      title={t("studio.repeatScheduleTitle")}
      closeLabel={t("common:actions.close")}
      onClose={() => {
        if (!busy) dismiss();
      }}
      contentClassName="gap-3 p-5"
      footer={
        <>
          <Button variant="outline" loading={answering === false} disabled={busy} onPress={() => void answer(false)}>
            <Text>{t("common:no")}</Text>
          </Button>
          <Button loading={answering === true} disabled={busy} onPress={() => void answer(true)}>
            <Text>{t("studio.repeatScheduleConfirm")}</Text>
          </Button>
        </>
      }
    >
      <Text wrapLongWords>
        {t(offer.credits === 1 ? "studio.repeatSinglePrompt" : "studio.repeatSchedulePrompt", {
          member: offer.client_name,
          sessions: offer.credits,
        })}
      </Text>
      <Pressable
        role="checkbox"
        aria-checked={recordPayment}
        disabled={busy}
        onPress={() => setPaidOfferId(recordPayment ? undefined : id)}
        className="min-h-11 flex-row items-center gap-3"
      >
        <View className={`h-5 w-5 items-center justify-center rounded border ${recordPayment ? "border-primary bg-primary" : "border-muted-foreground"}`}>
          {recordPayment && <Check size={14} color={palette[scheme].primaryForeground} aria-hidden />}
        </View>
        <Text className="min-w-0 flex-1" wrapLongWords>{t("studio.repeatRecordPayment")}</Text>
      </Pressable>
      <Text variant="muted" wrapLongWords>{t("studio.trainingPaymentDateHelp")}</Text>
      {failure?.id === id && <Text role="alert">{t(`studio.${failure.key}`)}</Text>}
    </Dialog>
  );
}
