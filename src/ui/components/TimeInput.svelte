<script lang="ts">
  import { formatHHMM, parseHHMM } from '../../domain/time';

  let {
    value,
    onchange,
    label,
  }: { value: number; onchange: (minutes: number) => void; label: string } = $props();
</script>

<input
  class="input time"
  type="time"
  step="300"
  aria-label={label}
  value={formatHHMM(value)}
  onchange={(e) => {
    try {
      onchange(parseHHMM(e.currentTarget.value));
    } catch {
      e.currentTarget.value = formatHHMM(value);
    }
  }}
/>

<style>
  .time {
    width: 8.6rem;
  }
</style>
