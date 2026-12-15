import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Tables } from '@organizer/schemas';

import { buildingOrgId } from '@/lib/building';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export const rateUtilities = ['water', 'gas'] as const;
export type UtilityRates = Pick<Tables<'building_utility_rates'>, typeof rateUtilities[number]>;

const ratesKey = ['building-utility-rates', buildingOrgId] as const;
const emptyRates: UtilityRates = { water: null, gas: null };

export function useBuildingUtilityRates(enabled = true) {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...ratesKey, session?.user.id],
    enabled: enabled && !!session,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('building_utility_rates')
        .select('water, gas').eq('organization_id', buildingOrgId).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data ?? emptyRates;
    },
  });
}

export function useSaveBuildingUtilityRates() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (rates: UtilityRates) => {
      const { error } = await supabase.from('building_utility_rates').upsert({ organization_id: buildingOrgId, ...rates });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ratesKey }),
  });
}
