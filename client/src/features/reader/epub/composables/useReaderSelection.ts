import { ref } from 'vue'
import type { SelectionDetail } from './useFoliateSelection'

export function useReaderSelection() {
  const visible = ref(false)
  const position = ref({ x: 0, y: 0 })
  const showBelow = ref(false)
  const text = ref('')
  const cfi = ref<string | null>(null)
  const contentIndex = ref<number | null>(null)
  const range = ref<Range | null>(null)
  const overlappingAnnotationId = ref<number | null>(null)
  const showNoteDialog = ref(false)
  const noteText = ref('')

  function show(detail: SelectionDetail, overlappingId: number | null = null) {
    text.value = detail.text
    cfi.value = detail.cfi ?? null
    contentIndex.value = detail.contentIndex ?? null
    range.value = detail.range ?? null
    position.value = { x: detail.popupPosition.x, y: detail.popupPosition.y }
    showBelow.value = detail.popupPosition.showBelow
    overlappingAnnotationId.value = overlappingId
    visible.value = true
  }

  function dismiss() {
    visible.value = false
  }

  function openNoteDialog(initialNote = '') {
    noteText.value = initialNote
    showNoteDialog.value = true
    dismiss()
  }

  return { visible, position, showBelow, text, cfi, contentIndex, range, overlappingAnnotationId, showNoteDialog, noteText, show, dismiss, openNoteDialog }
}
