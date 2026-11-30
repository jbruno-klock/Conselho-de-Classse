import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessRestrictedTabs, normalizeDisplayName } from './accessControl';

test('normalizeDisplayName removes accents, punctuation, casing, and extra spaces', () => {
  assert.equal(normalizeDisplayName('José Bruno P. KLock'), 'jose bruno p klock');
  assert.equal(normalizeDisplayName('Júlio César de Souza'), 'julio cesar de souza');
  assert.equal(normalizeDisplayName('  Secretaria   Colégio Solução  '), 'secretaria colegio solucao');
  assert.equal(normalizeDisplayName('Albani Mendes Felisbino'), 'albani mendes felisbino');
});

test('canAccessRestrictedTabs grants access to the 4 authorized logged-in users', () => {
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'Albani Mendes Felisbino', email: 'albani@escola.com' }, false),
    true
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'José Bruno P. KLock', email: 'outro@escola.com' }, false),
    true
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'José Bruno P. Klock', email: 'jbruno.klock@gmail.com' }, false),
    true
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'Júlio César de Souza', email: 'julio@escola.com' }, false),
    true
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'Secretaria Colégio Solução', email: 'sec@solucao.com' }, false),
    true
  );
});

test('canAccessRestrictedTabs denies access to other users, logged-out visitors, and local mode', () => {
  assert.equal(canAccessRestrictedTabs(null, false), false);
  assert.equal(canAccessRestrictedTabs(null, true), false);
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'Albani Mendes Felisbino', email: 'albani@escola.com' }, true),
    false
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: 'Professor Visitante', email: 'prof@fleming.com.br' }, false),
    false
  );
  assert.equal(
    canAccessRestrictedTabs({ displayName: '', email: 'anonimo@gmail.com' }, false),
    false
  );
});
