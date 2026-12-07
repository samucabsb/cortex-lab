"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { LabCanvas25DProps } from "./LabCanvas25D";

const DynamicLabCanvas25D = dynamic(
  () => import("./LabCanvas25D").then((m) => m.LabCanvas25D),
  {
    ssr: false,
    loading: () => (
      <section
        aria-label="Carregando Laboratório 2.5D"
        className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-editorial space-y-3.5"
      >
        <div className="h-6 w-56 rounded-lg bg-slate-100 animate-pulse" />
        <div className="h-[360px] sm:h-[430px] lg:h-[470px] rounded-2xl bg-slate-100 animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      </section>
    ),
  }
);

interface ErrorBoundaryState {
  hasError: boolean;
}

class SpatialErrorBoundary extends React.Component<
  { fallbackProps: LabCanvas25DProps; children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { fallbackProps: LabCanvas25DProps; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <DynamicLabCanvas25D {...this.props.fallbackProps} defaultCompact />;
    }
    return this.props.children;
  }
}

export const LabSpatialWrapper: React.FC<LabCanvas25DProps> = (props) => {
  return (
    <SpatialErrorBoundary fallbackProps={props}>
      <DynamicLabCanvas25D {...props} />
    </SpatialErrorBoundary>
  );
};
