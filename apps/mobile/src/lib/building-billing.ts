import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TablesInsert } from '@organizer/schemas';

import { billLines, type BuildingApartment, type BuildingBill, type ServiceInput, STANDARD_SERVICES } from '@/lib/bill-model';
import { buildingOrgId } from '@/lib/building';
import { supabase } from '@/lib/supabase';

const apartmentsKey = ['building-billing', buildingOrgId, 'apartments'];
const billsKey = ['building-billing', buildingOrgId, 'bills'];
const latestKey = ['building-billing', buildingOrgId, 'latest-services'];

export type ApartmentInput = Omit<TablesInsert<'building_apartments'>, 'organization_id'>;

export function useBuildingApartments(enabled = true) {
  return useQuery({
    queryKey: apartmentsKey,
    enabled,
    queryFn: async (): Promise<BuildingApartment[]> => {
      const { data, error } = await supabase.from('building_apartments').select('*')
        .eq('organization_id', buildingOrgId).order('number');
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveBuildingApartment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (apartment: ApartmentInput) => {
      const { error } = await supabase.from('building_apartments')
        .upsert({ ...apartment, organization_id: buildingOrgId });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: apartmentsKey }),
  });
}

export function useDeleteBuildingApartment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('building_apartments').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: apartmentsKey }),
  });
}

/** Bills of one month (YYYY-MM-01) with the previous bill of each apartment, for the paid-later warning. */
export function useBuildingBills(period: string, enabled = true) {
  return useQuery({
    queryKey: [...billsKey, period],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('building_bills').select('*')
        .eq('organization_id', buildingOrgId).lte('period', period).order('period', { ascending: false });
      if (error) throw error;
      const bills = data.filter((bill) => bill.period === period);
      const previous = new Map<string, BuildingBill>();
      for (const bill of data) {
        if (bill.period < period && !previous.has(bill.apartment_id)) previous.set(bill.apartment_id, bill);
      }
      return { bills, previous };
    },
  });
}

/** The most recent generated month, or null. */
export function useLatestBillPeriod(enabled = true) {
  return useQuery({
    queryKey: [...billsKey, 'latest-period'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('building_bills').select('period')
        .eq('organization_id', buildingOrgId).order('period', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data?.period ?? null;
    },
  });
}

/** Standard-service prices from the most recent generated month, keyed by label. */
export function useLatestBillServices(enabled = true) {
  return useQuery({
    queryKey: latestKey,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('building_bills').select('lines')
        .eq('organization_id', buildingOrgId).order('period', { ascending: false }).limit(20);
      if (error) throw error;
      const prices: Record<string, number> = {};
      for (const bill of data) {
        for (const line of billLines(bill)) {
          if (STANDARD_SERVICES.some((service) => service.label === line.label) && !(line.label in prices)) {
            prices[line.label] = line.price;
          }
        }
      }
      return prices;
    },
  });
}

function useInvalidateBills() {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: billsKey }),
    client.invalidateQueries({ queryKey: latestKey }),
  ]);
}

export function useGenerateBuildingBills() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: async ({ period, services, issuedOn, dueOn }: {
      period: string; services: ServiceInput[]; issuedOn: string; dueOn: string;
    }) => {
      const { error } = await supabase.rpc('generate_building_bills', {
        p_period: period,
        p_issued_on: issuedOn,
        p_due_on: dueOn,
        p_services: services.map(({ apartmentIds, ...service }) => ({ ...service, apartment_ids: apartmentIds })),
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteBuildingBills() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: async (period: string) => {
      const { error } = await supabase.rpc('delete_building_bills', { p_period: period });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useSetBuildingBillPaid() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: async ({ id, paid }: { id: string; paid: boolean }) => {
      const { error } = await supabase.rpc('set_building_bill_paid', { p_bill_id: id, p_paid: paid });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
