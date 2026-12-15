import { useLocalSearchParams } from 'expo-router';

import { BillEditScreen } from '@/features/bills/BillEditScreen';

export default function EditBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BillEditScreen id={id} />;
}
