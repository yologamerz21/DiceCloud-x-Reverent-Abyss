import { assert } from 'chai';

// RA: the in-app docs must not send TAC users to DiceCloud's Patreon or servers
if (Meteor.isServer) {
  describe('TAC default docs', function () {
    const text = Assets.getText('docs/defaultDocs.json');

    it('has no Patreon paywall or links', function () {
      assert.notMatch(text, /patreon/i);
      assert.notMatch(text, /\bPatron\b/);
    });

    it('has no dicecloud.com URLs', function () {
      assert.notMatch(text, /dicecloud\.com/i);
    });

    it('says every account can create libraries', function () {
      assert.include(text, 'Every account can create libraries.');
    });
  });
}
