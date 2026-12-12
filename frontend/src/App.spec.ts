import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import App from './App.vue'

describe('App', () => {
  it('zeigt den deutschen Platzhaltertext', () => {
    const wrapper = mount(App)

    expect(wrapper.text()).toContain('Labor-Queue')
    expect(wrapper.text()).toContain('Das Grundgerüst steht.')
  })
})
