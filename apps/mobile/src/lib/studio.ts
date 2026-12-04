import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

export interface Client {
  id: string;
  name: string;
  phone: string;
  note: string | null;
  linked: boolean;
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
    queryFn: async () => {
      const { data, error } = await supabase.rpc("studio_snapshot", {
        p_org: org!,
      });
      if (error) throw error;
      return data as unknown as Studio | null;
    },
  });
}
export function studioDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
