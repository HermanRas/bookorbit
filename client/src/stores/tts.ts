import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useIntervalFn } from '@vueuse/core'

export type TtsActivePanel = 'volume' | 'speed' | 'voice'

// Helper because SpeechSynthesis isn't always defined (SSR / older Safari builds).
function getSynth(): SpeechSynthesis | null {
    if (typeof window === 'undefined') return null
    return window.speechSynthesis ?? null
}

export const useTtsStore = defineStore('tts', () => {
    // -- Public state --
    const isVisible = ref(false)
    const isPlaying = ref(false)
    const isPaused = ref(false)
    const rate = ref(1.0)
    const volume = ref(1.0)
    const voiceURI = ref<string | null>(null)
    const voices = ref<SpeechSynthesisVoice[]>([])
    const currentText = ref('')
    const activePanel = ref<TtsActivePanel>('volume')

    // -- Internal state --
    let currentUtterance: SpeechSynthesisUtterance | null = null

    // Computed: which voice to use given the stored voiceURI. Falls back to default.
    const activeVoice = computed<SpeechSynthesisVoice | null>(() => {
        const wanted = voiceURI.value
        if (!wanted) return voices.value.find((v) => v.default) ?? voices.value[0] ?? null
        return voices.value.find((v) => v.voiceURI === wanted) ?? voices.value.find((v) => v.default) ?? voices.value[0] ?? null
    })

    const onSpeechEnd = ref<(() => void) | null>(null)

    function setOnSpeechEnd(callback: (() => void) | null): void {
        onSpeechEnd.value = callback
    }

    function restartPlaybackIfActive(): void {
        if (!currentText.value || (!isPlaying.value && !isPaused.value)) return
        const text = currentText.value
        stop()
        start(text)
    }

    // -- Voices loading --
    function loadVoices(): void {
        const synth = getSynth()
        if (!synth) return
        voices.value = synth.getVoices()
    }

    if (typeof window !== 'undefined') {
        const synth = getSynth()
        if (synth) {
            loadVoices()
            synth.onvoiceschanged = () => loadVoices()
        }
    }

    // -- UI control --
    function show(): void {
        isVisible.value = true
    }

    function hide(): void {
        isVisible.value = false
    }

    function setActivePanel(panel: TtsActivePanel): void {
        activePanel.value = activePanel.value === panel ? 'volume' : panel
    }

    // -- Setting mutators (called by widget; reader seeds on mount) --
    function setRate(value: number): void {
        rate.value = Math.min(2, Math.max(0.25, value))
        if (currentUtterance) {
            currentUtterance.rate = rate.value
            restartPlaybackIfActive()
        }
    }

    function setVolume(value: number): void {
        volume.value = Math.min(1, Math.max(0, value))
        if (currentUtterance) {
            currentUtterance.volume = volume.value
            restartPlaybackIfActive()
        }
    }

    function setVoiceURI(uri: string | null): void {
        voiceURI.value = uri
        if (currentUtterance) {
            currentUtterance.voice = activeVoice.value
            restartPlaybackIfActive()
        }
    }

    // -- Playback engine --
    function stop(): void {
        const synth = getSynth()
        synth?.cancel()
        currentUtterance = null
        isPlaying.value = false
        isPaused.value = false
    }

    function start(text: string): void {
        currentText.value = text
        const synth = getSynth()
        if (!synth) {
            return
        }

        // If we're already speaking (or paused), cancel the current utterance first.
        // The cancelled utterance's onend handler is a no-op (it checks currentUtterance !== utt),
        // so we can safely start a fresh one below.
        if (isPlaying.value || isPaused.value) {
            synth.cancel()
        }

        const utt = new SpeechSynthesisUtterance(text)
        utt.rate = rate.value
        utt.volume = volume.value
        const voice = activeVoice.value
        if (voice) utt.voice = voice

        utt.onend = () => {
            // Only commit final state if this is still the current utterance.
            if (currentUtterance !== utt) {
                return
            }
            currentUtterance = null
            isPlaying.value = false
            isPaused.value = false
            onSpeechEnd.value?.()
        }

        utt.onerror = (event) => {
            // 'canceled' / 'interrupted' errors fire when we replace the utterance intentionally —
            // those are expected, not failures. Only treat real errors as state resets.
            if (currentUtterance !== utt) return
            const err = (event as SpeechSynthesisErrorEvent).error
            if (err !== 'canceled' && err !== 'interrupted') {
                currentUtterance = null
                isPlaying.value = false
                isPaused.value = false
            }
        }

        currentUtterance = utt
        synth.speak(utt)
        isPlaying.value = true
        isPaused.value = false
    }

    function pause(): void {
        const synth = getSynth()
        if (!synth || !isPlaying.value || isPaused.value) return
        synth.pause()
        isPaused.value = true
    }

    function resume(): void {
        const synth = getSynth()
        if (!synth || !isPaused.value) return
        synth.resume()
        isPaused.value = false
    }

    function togglePlayPause(): void {
        if (isPaused.value) {
            resume()
        } else if (isPlaying.value) {
            pause()
        } else if (currentText.value) {
            start(currentText.value)
        }
    }

    // -- Chrome 15s idle bug workaround --
    // Some Chromium builds suspend long utterances after ~15s. Cycle pause/resume to keep
    // the engine alive while speaking. We only run this interval while actively speaking.
    const { pause: pauseIdleTimer, resume: resumeIdleTimer } = useIntervalFn(
        () => {
            const synth = getSynth()
            if (!synth) return
            synth.pause()
            // Microtask gap before resume so the engine actually registers the pause.
            setTimeout(() => synth.resume(), 50)
        },
        10_000,
        { immediate: false, immediateCallback: false },
    )

    watch(isPlaying, (playing) => {
        if (playing && !isPaused.value) {
            resumeIdleTimer()
        } else {
            pauseIdleTimer()
        }
    })

    return {
        // state
        isVisible,
        isPlaying,
        isPaused,
        rate,
        volume,
        voiceURI,
        voices,
        currentText,
        activePanel,
        // computed
        activeVoice,
        // actions
        show,
        hide,
        setActivePanel,
        setRate,
        setVolume,
        setVoiceURI,
        setOnSpeechEnd,
        start,
        pause,
        resume,
        stop,
        togglePlayPause,
        loadVoices,
    }
})
