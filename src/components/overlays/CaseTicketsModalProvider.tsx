"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  ProfileCat3BreakdownModal,
  type Cat3ModalLevel,
  type Cat3ModalScope,
} from "@/components/layout/ProfileSections";

export interface CaseTicketsRequest {
  category3: string;
  startDate?: string;
  endDate?: string;
  periodLabel?: string;
  profileLevel: Cat3ModalLevel;
  scope?: Cat3ModalScope;
  contextLabel: string;
}

interface CaseTicketsModalContextValue {
  openCaseTickets: (req: CaseTicketsRequest) => void;
}

const DEFAULT_CTX: CaseTicketsModalContextValue = {
  openCaseTickets: () => {},
};

const CaseTicketsModalContext = createContext<CaseTicketsModalContextValue>(DEFAULT_CTX);

export function useCaseTicketsModal(): CaseTicketsModalContextValue {
  return useContext(CaseTicketsModalContext);
}

export function CaseTicketsModalProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<CaseTicketsRequest | null>(null);

  const openCaseTickets = useCallback((req: CaseTicketsRequest) => {
    setRequest(req);
  }, []);

  const value = useMemo<CaseTicketsModalContextValue>(
    () => ({ openCaseTickets }),
    [openCaseTickets]
  );

  return (
    <CaseTicketsModalContext.Provider value={value}>
      {children}
      {request && (
        <ProfileCat3BreakdownModal
          category3={request.category3}
          profileLevel={request.profileLevel}
          scope={request.scope}
          contextLabel={request.contextLabel}
          initialTab="tickets"
          simpleTicketsOnly
          overrideStartDate={request.startDate}
          overrideEndDate={request.endDate}
          subtitleNote={request.periodLabel}
          onClose={() => setRequest(null)}
        />
      )}
    </CaseTicketsModalContext.Provider>
  );
}
