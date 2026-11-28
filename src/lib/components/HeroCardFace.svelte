<script lang="ts">
  import { cardArt } from '$lib/display'
  import { heroVariant } from '$lib/collection/promotional'

  let { index, name, enhanced = false, imageClass = '', decorative = false }: {
    index: number
    name: string
    enhanced?: boolean
    imageClass?: string
    decorative?: boolean
  } = $props()

  const alternate = $derived(enhanced ? heroVariant(index) : undefined)
</script>

<img
  src={cardArt(alternate?.enhanced ?? index)}
  alt={decorative ? '' : name + (alternate ? ' (alternate artwork)' : '')}
  width="280" height="527"
  loading="lazy" decoding="async"
  class={imageClass}
/>
