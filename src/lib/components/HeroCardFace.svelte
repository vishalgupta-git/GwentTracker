<script lang="ts">
  import { cardArt } from '$lib/display'

  let { index, name, enhanced = false, imageClass = '', decorative = false }: {
    index: number
    name: string
    enhanced?: boolean
    imageClass?: string
    decorative?: boolean
  } = $props()
</script>

<div class="relative inline-block max-w-full">
  <img
    src={cardArt(index)}
    alt={decorative ? '' : name + (enhanced ? ' (Roach-enabled)' : '')}
    width="280" height="527"
    loading="lazy" decoding="async"
    class={imageClass}
  />
  {#if enhanced}
    <span class="pointer-events-none absolute inset-x-[8%] bottom-[12%] rounded border border-amber-300/80 bg-black/85 px-1 py-0.5 text-center text-[9px] font-semibold leading-tight text-amber-100 sm:text-[10px]" aria-hidden="true">
      Muster · Roach
    </span>
  {/if}
</div>
