<script setup lang="ts">
import { computed } from 'vue'
import { Gauge, Pause, Play, Settings, Square, Volume2, X } from '@lucide/vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useTtsStore } from '@/stores/tts'

const props = defineProps<{
  /**
   * Called whenever the user changes a persistent setting (rate / volume / voice).
   * Owner is responsible for persisting (typically via useReaderSettings.updateBookSettings).
   */
  onSettingsChange: (patch: { ttsRate?: number; ttsVolume?: number; ttsVoiceURI?: string | null }) => void
}>()

const tts = useTtsStore()

// -- Slider fill helpers (matching ReaderFooter.vue's gradient pattern) --
function rangeStyle(value: number, min: number, max: number): Record<string, string> {
  const pct = ((value - min) / (max - min)) * 100
  return {
    accentColor: 'var(--primary)',
    background: `linear-gradient(to right, var(--primary) ${pct}%, var(--border) ${pct}%)`,
  }
}

const rateStyle = computed(() => rangeStyle(tts.rate, 0.25, 2))
const volumeStyle = computed(() => rangeStyle(tts.volume, 0, 1))

function onRateInput(e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  tts.setRate(v)
  props.onSettingsChange({ ttsRate: tts.rate })
}

function onVolumeInput(e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  tts.setVolume(v)
  props.onSettingsChange({ ttsVolume: tts.volume })
}

function onVoiceChange(e: Event) {
  const uri = (e.target as HTMLSelectElement).value || null
  tts.setVoiceURI(uri)
  props.onSettingsChange({ ttsVoiceURI: tts.voiceURI })
}

function onClose() {
  tts.stop()
  tts.hide()
}

function onStop() {
  tts.stop()
}

// Speed label text, e.g. "x1.00"
const rateLabel = computed(() => `x${tts.rate.toFixed(2)}`)
</script>

<template>
  <Teleport to="body">
    <TooltipProvider>
      <div
        v-if="tts.isVisible"
        class="fixed bottom-4 right-4 z-50 w-[360px] bg-card/95 backdrop-blur-md text-card-foreground rounded-xl border border-border shadow-xl p-3 flex flex-col gap-3 select-none"
        @mousedown.stop
      >
        <!-- Header -->
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Volume2 :size="16" class="text-muted-foreground" />
            <span class="text-sm font-medium">Reading Mode</span>
          </div>
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="flex items-center justify-center w-7 h-7 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                aria-label="Close reading mode"
                @click="onClose"
              >
                <X :size="16" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Close</TooltipContent>
          </Tooltip>
        </div>

        <!-- Middle panel (volume / speed / voice, mutually exclusive) -->
        <div class="min-h-[44px] flex items-center bg-muted/40 rounded-lg px-3 py-2">
          <!-- Volume (default) -->
          <div v-if="tts.activePanel === 'volume'" class="flex items-center w-full gap-3">
            <Volume2 :size="16" class="text-muted-foreground shrink-0" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="tts.volume"
              class="flex-1 h-1 rounded-full appearance-none cursor-pointer"
              :style="volumeStyle"
              aria-label="Volume"
              @input="onVolumeInput"
            />
          </div>

          <!-- Speed -->
          <div v-else-if="tts.activePanel === 'speed'" class="flex items-center w-full gap-3">
            <Gauge :size="16" class="text-muted-foreground shrink-0" />
            <input
              type="range"
              min="0.25"
              max="2"
              step="0.05"
              :value="tts.rate"
              class="flex-1 h-1 rounded-full appearance-none cursor-pointer"
              :style="rateStyle"
              aria-label="Speed"
              @input="onRateInput"
            />
            <span class="text-xs font-semibold text-primary min-w-[40px] text-right">{{ rateLabel }}</span>
          </div>

          <!-- Voice -->
          <div v-else-if="tts.activePanel === 'voice'" class="flex items-center w-full gap-2">
            <select
              :value="tts.voiceURI ?? ''"
              class="flex-1 h-8 px-2 rounded-md border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              aria-label="Voice"
              @change="onVoiceChange"
            >
              <option v-if="tts.voices.length === 0" value="">Loading voices…</option>
              <option v-for="v in tts.voices" :key="v.voiceURI" :value="v.voiceURI">
                {{ v.name }} ({{ v.lang }})
              </option>
            </select>
          </div>
        </div>

        <!-- Bottom controls -->
        <div class="flex items-center justify-between">
          <!-- Left: play/pause + stop -->
          <div class="flex items-center gap-3">
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="flex items-center justify-center w-10 h-10 rounded-full border-2 transition-colors"
                  :class="tts.isPlaying && !tts.isPaused ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5'"
                  :aria-label="tts.isPlaying && !tts.isPaused ? 'Pause' : 'Play'"
                  @click="tts.togglePlayPause"
                >
                  <Pause v-if="tts.isPlaying && !tts.isPaused" :size="18" />
                  <Play v-else :size="18" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{{ tts.isPlaying && !tts.isPaused ? 'Pause' : 'Play' }}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="flex items-center justify-center w-10 h-10 rounded-full border-2 border-border text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-colors"
                  aria-label="Stop"
                  @click="onStop"
                >
                  <Square :size="14" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Stop & reset</TooltipContent>
            </Tooltip>
          </div>

          <!-- Right: speed / voice toggles -->
          <div class="flex items-center gap-3">
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="flex items-center justify-center w-10 h-10 rounded-full border-2 transition-colors"
                  :class="tts.activePanel === 'speed' ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5'"
                  aria-label="Speed"
                  @click="tts.setActivePanel('speed')"
                >
                  <Gauge :size="18" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Speed</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="flex items-center justify-center w-10 h-10 rounded-full border-2 transition-colors"
                  :class="tts.activePanel === 'voice' ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5'"
                  aria-label="Voice"
                  @click="tts.setActivePanel('voice')"
                >
                  <Settings :size="18" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Voice</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </TooltipProvider>
  </Teleport>
</template>
