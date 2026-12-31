export default {
  compilerOptions: { warningFilter: (w) => !['class_directive_deprecated', 'a11y_click_events_have_key_events'].includes(w.code) },
};
