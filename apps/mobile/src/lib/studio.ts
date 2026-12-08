import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "./supabase";

export interface Client {
  id: string;
  name: string;
  phone: string;
  note: string | null;
  linked: boolean;
  account_id?: string | null;
  account_deleted?: boolean;
  pending_invitation_email?: string | null;
  avatar_path?: string | null;
  color?: string | null;
  auto_renew: boolean;
  single_repetitions?: number | null;
  archived?: boolean;
  package_credits?: number | null;
}
export interface StudioPackage {
  id: string;
  client: string;
  credits: number;
  opening_used: number;
  price: number;
  paid: string;
  expires: string;
  renewal_on?: string;
  reminder_on?: string;
}
export interface Session {
  id: string;
  package: string | null;
  client?: string | null;
  trial_name?: string | null;
  starts: string;
  minutes: number;
  note: string | null;
  status: "booked" | "held" | "cancelled";
}
export interface Studio {
  manager: boolean;
  reminder_minutes: number;
  capacity: number;
  discount: number;
  clients: Client[];
  prices: { client: string; credits: number; price: number }[];
  packages: StudioPackage[];
  sessions: Session[];
}
export function useStudio(org?: string) {
  return useQuery({
    queryKey: ["studio", org],
    enabled: !!org,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("studio_snapshot", {
        p_org: org!,
      });
      if (error) throw error;
      return data as unknown as Studio | null;
    },
  });
}
export function useStudioRepeatOffers(org: string) {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ["studio-repeat-offers", org, userId],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_studio_repeat_offers", {
        p_org: org,
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useMyStudioActivitySessions(enabled: boolean) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: ["my-studio-activity-sessions", userId],
    enabled: enabled && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_studio_activity_sessions");
      if (error) throw error;
      return data;
    },
  });
  const { refetch } = query;
  useFocusEffect(useCallback(() => {
    if (enabled && userId) void refetch({ cancelRefetch: false });
  }, [enabled, refetch, userId]));
  return query;
}

export function studioDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function studioRemovalDetails(studio: Studio, clientId: string, now = Date.now()) {
  const packages = studio.packages.filter((pack) => pack.client === clientId);
  const ids = new Set(packages.map((pack) => pack.id));
  const upcoming = studio.sessions.filter((session) =>
    session.status === 'booked' && Date.parse(session.starts) > now &&
    (session.client === clientId || (session.package && ids.has(session.package))),
  ).length;
  const paid = packages.filter((pack) => pack.price > 0).map((pack) => ({
    id: pack.id,
    credits: pack.credits,
    remaining: pack.credits - pack.opening_used -
      studio.sessions.filter((session) => session.package === pack.id && session.status === 'held').length,
  })).filter((pack) => pack.remaining > 0);
  return { upcoming, paid };
}
