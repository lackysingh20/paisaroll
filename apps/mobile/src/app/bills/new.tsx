import { CATEGORY_IDS } from '@paisaroll/engine';
import { useLocalSearchParams } from 'expo-router';

import { BillEditScreen } from '@/features/bills/BillEditScreen';
import type { BillCategory } from '@/features/bills/model/bills';
import { LOAN_TYPES, type LoanType } from '@/features/emi/model/calculator';

export default function NewBill() {
  const { category, amount, loan } = useLocalSearchParams<{
    category?: string;
    amount?: string;
    loan?: string;
  }>();
  const paise = Number(amount);
  return (
    <BillEditScreen
      prefill={{
        category: (CATEGORY_IDS as readonly string[]).includes(category ?? '')
          ? (category as BillCategory)
          : undefined,
        amountPaise: Number.isInteger(paise) && paise > 0 ? paise : undefined,
        emiLoanType: (LOAN_TYPES as readonly string[]).includes(loan ?? '')
          ? (loan as LoanType)
          : undefined,
      }}
    />
  );
}
