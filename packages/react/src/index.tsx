import { useEffect, useRef, type CSSProperties } from "react";
import {
  mountIntelligentUI,
  type IntelligentUIHandle,
  type MountOptions,
  type RuntimeSnapshot,
} from "@intelligent-ui/vanilla";

export type { IntelligentUIHandle, MountOptions, RuntimeSnapshot };

export interface IntelligentUIProps extends Omit<MountOptions, "source"> {
  source?: string;
  streaming?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function IntelligentUI(props: IntelligentUIProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const handle = useRef<IntelligentUIHandle | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const {
    source = "",
    streaming = false,
    className,
    style,
    theme,
  } = props;

  useEffect(() => {
    if (!ref.current) return;
    handle.current = mountIntelligentUI(ref.current, {
      theme: latest.current.theme,
      components: latest.current.components,
      actions: latest.current.actions,
      allowedActions: latest.current.allowedActions,
      onAction: (name, payload) => latest.current.onAction?.(name, payload),
      resolveImage: (query, jobId) => latest.current.resolveImage?.(query, jobId) ?? null,
      extraComponents: latest.current.extraComponents,
      onError: (error) => latest.current.onError?.(error),
      onUpdate: (snapshot) => latest.current.onUpdate?.(snapshot),
    });
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // Mount once; updates flow through the source effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    handle.current?.setSource(source, streaming);
  }, [source, streaming]);

  useEffect(() => {
    if (theme) handle.current?.setTheme(theme);
  }, [theme]);

  return <div ref={ref} className={className} style={style} />;
}
