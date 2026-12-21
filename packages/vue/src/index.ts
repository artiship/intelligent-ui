import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import {
  mountIntelligentUI,
  type IntelligentUIHandle,
  type MountOptions,
  type ThemeTokens,
} from "@intelligent-ui/vanilla";

export const IntelligentUI = defineComponent({
  name: "IntelligentUI",
  props: {
    source: { type: String, default: "" },
    streaming: { type: Boolean, default: false },
    theme: { type: Object as PropType<ThemeTokens>, default: undefined },
    actions: { type: Object as PropType<MountOptions["actions"]>, default: undefined },
    allowedActions: { type: Array as PropType<string[]>, default: undefined },
    resolveImage: { type: Function as PropType<MountOptions["resolveImage"]>, default: undefined },
  },
  setup(props) {
    const el = ref<HTMLElement | null>(null);
    let handle: IntelligentUIHandle | null = null;

    onMounted(() => {
      if (!el.value) return;
      handle = mountIntelligentUI(el.value, {
        theme: props.theme,
        actions: props.actions,
        allowedActions: props.allowedActions,
        resolveImage: props.resolveImage,
        source: props.source,
      });
      handle.setSource(props.source, props.streaming);
    });

    watch(
      () => [props.source, props.streaming] as const,
      ([source, streaming]) => {
        handle?.setSource(source, streaming);
      },
    );

    watch(
      () => props.theme,
      (theme) => {
        if (theme) handle?.setTheme(theme);
      },
    );

    onBeforeUnmount(() => {
      handle?.destroy();
      handle = null;
    });

    return () => h("div", { ref: el });
  },
});

export default IntelligentUI;
