# Material request workflow

1. The customer selects steel, wood or granite (or asks for help choosing), describes the requirement, and supplies dimensions, quantities and contact details. Drawings and reference files are optional.
2. The enquiry API saves the request. Files use signed uploads to a private bucket; completion is checked before staff can download them.
3. Authorised staff review `/admin`, including incomplete-upload warnings, and contact the customer using an agreed external process.
4. Staff confirm material availability, processing, delivery, price and timing with the relevant suppliers or partners. Prepare and send a written quote outside the app. Do not promise capacity, pricing or dates before confirmation.
5. Record status changes in the staff page. `quoted` and `approved` are tracking labels, not proof that a quote was sent, payment was made, or work was accepted by a partner.

The application does not send notifications, generate quotations, record approvals or automate production. The team must monitor new enquiries and manage those steps separately. See [README](../README.md) for isolated setup and launch requirements.

Staff may draft and preview rectangular sheet-cutting rules in the admin workspace. Those previews are not quotations. Arbitrary geometries and uploaded drawings cannot yet be priced automatically; preserve the enquiry path for them.
