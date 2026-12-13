import { openDialog } from './dialog-focus.js';
import { createAccountClient } from '../persistence/account-client.js';
import { createCampaignSync } from '../application/campaign-sync.js';
import { exportCampaign, campaignFilename } from '../application/campaigns.js';

export function createAccountPanel({ store, library, client = createAccountClient() }) {
  const dialog = document.getElementById('account-dialog');
  const element = (id) => document.getElementById(`account-${id}`);
  const listeners = new AbortController();
  const listen = (target, type, callback) =>
    target.addEventListener(type, callback, { signal: listeners.signal });
  let user;
  let busy = false;
  let codeEmail;
  const message = (text, error = false) => {
    element('message').textContent = text;
    element('message').dataset.kind = error ? 'error' : 'status';
  };
  const sync = () => createCampaignSync({ client, store, library, accountId: user.id });
  function paintIdentity() {
    element('email-form').hidden = Boolean(user);
    element('code-form').hidden = Boolean(user) || !codeEmail;
    element('campaigns').hidden = !user;
    element('identity').textContent = user?.email || '';
  }
  async function run(progress, work) {
    if (busy) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll('button, input').forEach((control) => {
      control.disabled = true;
    });
    message('');
    const feedback = setTimeout(() => {
      if (!listeners.signal.aborted) message(progress);
    }, 180);
    try {
      await work();
    } catch (error) {
      const unavailable = error.name === 'TimeoutError' || error instanceof TypeError;
      message(
        unavailable
          ? 'Account service unavailable. Check your connection and try again.'
          : error.message,
        true,
      );
    } finally {
      clearTimeout(feedback);
      busy = false;
      dialog.removeAttribute('aria-busy');
      dialog.querySelectorAll('button, input').forEach((control) => {
        control.disabled = false;
      });
      paintIdentity();
    }
  }
  function button(text, callback) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    listen(control, 'click', callback);
    return control;
  }
  function action(text, progress, callback) {
    return button(text, () => run(progress, callback));
  }
  function row(title, actions) {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = title;
    item.append(name);
    if (actions.length) {
      const controls = document.createElement('div');
      controls.className = 'cluster';
      controls.append(...actions);
      item.append(controls);
    }
    return item;
  }
  async function download(campaign) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(
      new Blob([exportCampaign(campaign)], { type: 'application/json' }),
    );
    link.href = url;
    link.download = campaignFilename(campaign);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message('Campaign download started.');
  }
  // The transfer is already committed. A failed list refresh must not prompt
  // a second import or leave users unsure which copy was actually saved.
  async function completed(text) {
    try {
      await refresh();
      message(text);
    } catch {
      message(`${text} Refresh to update the list of account copies.`, true);
    }
  }
  async function upload(campaign) {
    try {
      await sync().upload(campaign.id);
    } catch (error) {
      if (error.status >= 500 || error.name === 'TimeoutError' || error instanceof TypeError) {
        const { reason, readOnly, pending, unsaved } = store.status();
        const local = !reason && !readOnly && !pending && !unsaved ? 'Saved on this device. ' : '';
        message(`${local}Account save unconfirmed. Refresh account copies before retrying.`, true);
        return;
      }
      throw error;
    }
    await completed(`Saved “${campaign.name}” to your account.`);
  }
  async function refresh() {
    const { campaigns } = await client.list();
    const localList = element('local-list');
    localList.replaceChildren(
      ...library
        .snapshotCampaigns()
        .map((campaign) =>
          row(campaign.name, [
            action('Save to account', 'Syncing…', () => upload(campaign)),
            action('Export local', 'Exporting…', () => download(campaign)),
          ]),
        ),
    );
    const remoteList = element('remote-list');
    remoteList.replaceChildren(
      ...campaigns.map((campaign) =>
        row(campaign.name, [
          action('Load on this device', 'Syncing…', async () => {
            await sync().load(campaign.id);
            await completed(`Loaded “${campaign.name}” on this device.`);
          }),
          action('Import as copy', 'Syncing…', async () => {
            await sync().load(campaign.id, { asCopy: true });
            await completed(`Imported a separate copy of “${campaign.name}”.`);
          }),
          action('Export account copy', 'Downloading…', async () =>
            download((await client.get(campaign.id)).campaign),
          ),
          action('Delete account copy', 'Deleting account copy…', async () => {
            if (
              !window.confirm(
                `Delete the account copy of “${campaign.name}”? Local campaigns will be kept.`,
              )
            ) {
              message('Deletion cancelled.');
              return;
            }
            await client.remove(campaign.id, campaign.revision);
            await completed('Account copy deleted. Local campaigns have been kept.');
          }),
        ]),
      ),
    );
    // Let the player choose the copy. Never transfer one from an empty state.
    const local = localList.querySelector('button');
    const remote = remoteList.querySelector('button');
    if (!local)
      localList.append(
        row('No local campaigns yet.', [
          remote
            ? button('Choose an account copy', () => remote.focus())
            : button('New campaign', () => {
                dialog.close();
                const create = document.getElementById('new-campaign');
                create.focus({ preventScroll: true });
                create.click();
              }),
        ]),
      );
    if (!remote)
      remoteList.append(
        row(
          'No account copies yet.',
          local ? [button('Choose a local campaign to save', () => local.focus())] : [],
        ),
      );
  }
  listen(document.getElementById('close-account'), 'click', () => {
    if (!busy) dialog.close();
  });
  listen(dialog, 'cancel', (event) => {
    if (busy) event.preventDefault();
  });
  listen(element('email-form'), 'submit', (event) => {
    event.preventDefault();
    const email = element('email').value.trim();
    void run('Sending code…', async () => {
      await client.sendCode(email);
      codeEmail = email;
      element('code-form').hidden = false;
      element('code').value = '';
      element('send-code').textContent = 'Resend sign-in code';
      message('Check your email. The code expires in five minutes.');
    }).then(() => {
      if (codeEmail) element('code').focus();
    });
  });
  listen(element('code-form'), 'submit', (event) => {
    event.preventDefault();
    const otp = element('code').value.trim();
    void run('Signing in…', async () => {
      await client.signIn(codeEmail, otp);
      element('code').value = '';
      user = (await client.session())?.user;
      if (!user) throw new Error('Sign-in could not be confirmed. Retry signing in.');
      await refresh();
      message('Signed in. Choose which campaigns to save or load.');
    });
  });
  listen(element('sign-out'), 'click', () =>
    run('Signing out…', async () => {
      await client.signOut();
      user = undefined;
      codeEmail = undefined;
      element('code').value = '';
      element('local-list').replaceChildren();
      element('remote-list').replaceChildren();
      message('Signed out. Local campaigns stay on this device.');
    }),
  );
  listen(element('refresh'), 'click', () =>
    run('Refreshing account copies…', async () => {
      await refresh();
      message('Account copies refreshed.');
    }),
  );
  return {
    async open() {
      openDialog(dialog);
      await run('Checking account…', async () => {
        user = (await client.session())?.user;
        paintIdentity();
        if (user) await refresh();
        message('');
      });
      (user ? element('refresh') : element('email')).focus();
    },
    dispose() {
      listeners.abort();
      if (dialog.open) dialog.close();
    },
  };
}
