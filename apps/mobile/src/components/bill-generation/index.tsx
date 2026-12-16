import { ApartmentRegister } from './apartment-register';

/** Admin section for monthly building bills: register, generation and payment status. */
export function BillGeneration({ isOwner }: { isOwner: boolean }) {
  return <ApartmentRegister isOwner={isOwner} />;
}
