<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSessionStore } from '@/stores/session'
import { useOrdersStore } from '@/stores/orders'
import LoginView from '@/components/LoginView.vue'
import QueueView from '@/components/QueueView.vue'
import OrderDetail from '@/components/OrderDetail.vue'
import OrderForm from '@/components/OrderForm.vue'

const session = useSessionStore()
const orders = useOrdersStore()

const createOpen = ref(false)

// Detail and form are never open at the same time. If the queue opens a
// detail, the form closes; conversely, the form closes the detail.
watch(
  () => orders.detailNumber,
  (number) => {
    if (number !== null) createOpen.value = false
  },
)

// After logout the next session starts without an open form.
watch(
  () => session.isAuthenticated,
  (authenticated) => {
    if (!authenticated) createOpen.value = false
  },
)

function toggleCreateForm(): void {
  createOpen.value = !createOpen.value
  if (createOpen.value) orders.closeDetail()
}

async function logout(): Promise<void> {
  await session.logout()
}
</script>

<template>
  <div class="app">
    <header class="header">
      <div class="header-title">
        <h1>Dental Lab Order Management</h1>
        <p class="subtitle">
          Auftragsverwaltung für Dentallabore
        </p>
      </div>

      <div
        v-if="session.isAuthenticated"
        class="account"
      >
        <p class="account-text">
          Angemeldet als
          <strong>{{ session.user?.username }}</strong>
        </p>
        <div class="account-actions">
          <button
            type="button"
            class="header-button"
            aria-controls="create-panel"
            :aria-expanded="createOpen"
            @click="toggleCreateForm"
          >
            Auftrag anlegen
          </button>
          <button
            type="button"
            class="logout-button"
            :disabled="session.loading"
            @click="logout"
          >
            Abmelden
          </button>
        </div>
      </div>
    </header>

    <main class="content">
      <LoginView v-if="!session.isAuthenticated" />
      <template v-else>
        <QueueView class="queue-area" />
        <OrderForm
          v-if="createOpen"
          class="create-area"
          @close="createOpen = false"
        />
        <OrderDetail
          v-else-if="orders.detailNumber !== null"
          class="detail-area"
        />
      </template>
    </main>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-md);
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: var(--space-lg) var(--space-lg) var(--space-md);
}

.header h1 {
  margin: 0;
  font-size: 1.75rem;
}

.subtitle {
  margin: var(--space-sm) 0 0;
  color: var(--color-text-muted);
}

.account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-md);
}

.account-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
}

.account-text {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.content {
  display: flex;
  flex: 1;
  align-items: flex-start;
  justify-content: center;
  gap: var(--space-md);
  width: 100%;
  max-width: 72rem;
  margin: 0 auto;
  padding: var(--space-md) var(--space-lg) var(--space-lg);
}

.queue-area {
  flex: 1 1 34rem;
  min-width: 0;
}

.detail-area,
.create-area {
  flex: 1 1 26rem;
  min-width: 0;
  max-width: 34rem;
}

.logout-button,
.header-button {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
}

.header-button {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-surface);
  font-weight: 600;
}

@media (max-width: 960px) {
  .content {
    flex-direction: column;
    align-items: stretch;
  }

  .detail-area,
  .create-area {
    max-width: none;
  }
}

@media (max-width: 480px) {
  .header,
  .content {
    padding-right: var(--space-md);
    padding-left: var(--space-md);
  }
}
</style>
