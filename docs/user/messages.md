# Messages

Messages are an in-application chat between user functions, within the session's scope. They need `messages.view` to read and `messages.send` to send; `messages.view_all` shows every message of the scope. Messages are online only.

- **Recipients.** A message goes from your function to **To** functions, each of which acknowledges it once, and **CC** functions. Only functions that can receive messages can be addressed; some functions are copied on every message.
- **Priority** I to IV; admins name them in Message settings.
- **Tags**: global ones, set by admins, and the scope's.
- **Transmission way**: how the message was passed on, such as Tetra, Email or pager.
- **Attachments**: up to 10 images (PNG, JPEG, GIF, WebP) or PDFs.

On the desktop, the **Messages** widget has the inbox, sent and all messages. The menu bar shows unread messages, and new ones pop up as notifications. On `/m`, Messages has a badge in the navigation.

Admins turn the chat on per scope; see [Admin widgets](../runtime/README.md#messages).
