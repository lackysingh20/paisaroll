import { CATEGORY_IDS } from '@paisaroll/engine';
import { useLocalSearchParams } from 'expo-router';

import { BillEditScreen } from '@/features/bills/BillEditScreen';
import type { BillCategory } from '@/features/bills/model/bills';

export default function NewBill() {
  const { category, amount } = useLocalSearchParams<{ category?: string; amount?: string }>();
  const paise = Number(amount);
  return (
    <BillEditScreen
      prefill={{
        category: (CATEGORY_IDS as readonly string[]).includes(category ?? '')
          ? (category as BillCategory)
          : undefined,
        amountPaise: Number.isInteger(paise) && paise > 0 ? paise : undefined,
      }}
    />
  );
}
