(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? {
          theme: require('./theme'),
          format: require('./format'),
          cssShared: require('./css-shared'),
          cssComposer: require('./css-composer'),
          cssTopbar: require('./css-topbar')
        }
      : {
          theme: root.__AgyPitotModules.theme,
          format: root.__AgyPitotModules.format,
          cssShared: root.__AgyPitotModules.cssShared,
          cssComposer: root.__AgyPitotModules.cssComposer,
          cssTopbar: root.__AgyPitotModules.cssTopbar
        };
  const api = factory(mod.theme, mod.format, mod.cssShared, mod.cssComposer, mod.cssTopbar);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.styles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (theme, format, cssShared, cssComposer, cssTopbar) {
  'use strict';

  return {
    ...theme,
    ...format,
    SHARED_CSS: cssShared.SHARED_CSS,
    SUBAGENT_BADGE_CSS: cssShared.SUBAGENT_BADGE_CSS,
    COMPOSER_CSS: cssComposer.COMPOSER_CSS,
    TOPBAR_CSS: cssTopbar.TOPBAR_CSS
  };
});
