<script setup>
const model = defineModel({ type: [Number, String] })
defineProps({ label: String, unit: String, hint: String, limits: Object })
const change = (value) => { model.value = value === '' || value === null ? '' : Number(String(value).replace(',', '.')) }
const bad = (value, { min, max, decimal }) => value === '' || Number.isNaN(value) || value < min || value > max || (!decimal && !Number.isInteger(Number(value)))
</script>

<template>
  <q-input
    :model-value="model" type="number" :inputmode="limits.decimal ? 'decimal' : 'numeric'" :step="limits.decimal ? 'any' : 1" outlined dense
    :label="label" :suffix="unit" :hint="hint || undefined" :error="bad(model, limits)" :error-message="`De ${limits.min} a ${limits.max}`" hide-bottom-space
    @update:model-value="change" @focus="$event.target.select()"
  />
</template>
