<script setup lang="ts">
// One page: the notes of the example API. The page shows the failure of the API instead of a blank screen.
interface Note {
  id: number
  title: string
  createdAt: string
}

const notes = ref<Note[]>([])
const title = ref('')
const error = ref<string | null>(null)

async function load() {
  try {
    notes.value = await $fetch<Note[]>('/api/notes')
    error.value = null
  } catch {
    error.value = 'The app cannot reach its database right now.'
  }
}

async function add() {
  if (!title.value.trim()) return
  await $fetch('/api/notes', { method: 'POST', body: { title: title.value } })
  title.value = ''
  await load()
}

async function remove(noteId: number) {
  await $fetch(`/api/notes/${noteId}`, { method: 'DELETE' })
  await load()
}

onMounted(load)
</script>

<template>
  <main>
    <h1>Notes</h1>
    <form @submit.prevent="add">
      <input v-model="title" aria-label="Title" maxlength="200" placeholder="A new note" />
      <button type="submit">Add</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <ul>
      <li v-for="note in notes" :key="note.id">
        {{ note.title }}
        <button type="button" :aria-label="`Delete ${note.title}`" @click="remove(note.id)">Delete</button>
      </li>
    </ul>
  </main>
</template>
