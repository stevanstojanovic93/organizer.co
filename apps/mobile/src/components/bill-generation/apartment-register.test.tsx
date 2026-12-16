import { fireEvent, render, screen } from '@testing-library/react-native';

import { ApartmentRegister } from './apartment-register';

jest.mock('lucide-react-native', () => ({ Plus: () => null, Trash2: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, values?: Record<string, unknown>) => `${key}${values?.number ?? ''}` }),
}));
jest.mock('@/providers/theme-provider', () => ({ useTheme: () => ({ scheme: 'light' }) }));
jest.mock('@/lib/building-billing', () => ({
  useBuildingApartments: () => ({
    data: [
      { id: 'a3', number: 3, owner_name: 'Owner Three', area_m2: 50, parking_area_m2: null, opening_debt: 0, active: true },
      { id: 'a5', number: 5, owner_name: 'Owner Five', area_m2: 70, parking_area_m2: 12, opening_debt: 0, active: true },
    ],
  }),
  useSaveBuildingApartment: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteBuildingApartment: () => ({ mutate: jest.fn(), isPending: false }),
}));

test('choosing another apartment while editing shows that apartment', async () => {
  await render(<ApartmentRegister isOwner />);
  await fireEvent.press(screen.getByLabelText('settings:bills.editApartment3'));
  expect(screen.getByDisplayValue('Owner Three')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('settings:bills.editApartment5'));
  expect(screen.getByDisplayValue('Owner Five')).toBeTruthy();
  expect(screen.queryByDisplayValue('Owner Three')).toBeNull();
});
