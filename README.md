# WhatsApp — Gemini Canvas Application

Repository: `applestoree/wa`  
Default branch: `main`

This repository contains the WhatsApp Gemini Canvas frontend requirement, Supabase Edge Function source, Supabase CLI configuration, and database migration artifacts.

## Supabase reconstruction status

- The three Edge Function source files are tracked and were synchronized with the currently deployed source during the 2026-12-01 audit.
- The tracked Edge Function configuration sets `verify_jwt = false` for all three functions.
- The database migration history in the connected project contains five versions, but only the final migration SQL is currently tracked here. Four historical SQL bodies remain unrecovered.
- Therefore, **the repository is not yet a complete clean-database bootstrap source**. Do not treat the final read-only migration as a baseline schema migration.

Before reconstructing an environment, read:
- [Supabase reconstruction guide](docs/SUPABASE_RECONSTRUCTION.md)
- [Supabase migration inventory](supabase/migrations/README.md)
- [Supabase project assets](supabase/README.md)

**Production boundary:** repository documentation and source edits do not apply migrations, deploy Edge Functions, or modify the active Supabase project. Never commit secret values or production data.

---

## Original application requirement

The requirement text below is retained as the application's functional reference. Its historical function-version labels describe the earlier requirement snapshot; use the current tracked source and reconstruction guide for the repository's audited source state.

REQUIREMENT FINAL — WHATSAPP GEMINI CANVAS APPLICATION

Versi: 1.1
Platform: Gemini Canvas
Framework: React
Entry Point: Single App.jsx
Backend: Supabase
Integration: Supabase Edge Functions + Supabase Realtime
Mode: READ ONLY
Status: Requirement hasil audit database dan Edge Functions

1. Tujuan Aplikasi

Membangun aplikasi WhatsApp berbasis Gemini Canvas dengan antarmuka mobile menyerupai WhatsApp.

Aplikasi berfungsi untuk:

Melihat daftar kontak WhatsApp.

Melihat daftar percakapan.

Membaca riwayat pesan masuk dan keluar.

Melihat status pesan.

Menerima pesan baru secara realtime.

Memperbarui tampilan ketika status pesan berubah.

Supabase merupakan sumber data utama aplikasi.

2. Teknologi

Komponen

Requirement

Platform

Gemini Canvas

Framework

React

Entry point

App.jsx

Backend

Supabase

Database

PostgreSQL

Client

@supabase/supabase-js

Data API

Supabase Edge Functions

Realtime

Supabase Realtime

Authentication

Tidak diwajibkan untuk requirement ini

UI

Mobile-first

Aplikasi menggunakan kemampuan native Gemini Canvas dan tidak membutuhkan Gemini API Key.

3. Konfigurasi Supabase

Aplikasi membutuhkan:

Supabase Project URL.

Supabase Publishable Key.

Tidak boleh menggunakan:

Supabase Service Role Key.

Supabase Secret Key.

WhatsApp Access Token.

WhatsApp App Secret.

WhatsApp Verify Token.

Semua credential server-side harus tetap berada di Supabase Secrets.

4. Database Source of Truth

Aplikasi menggunakan tiga tabel aktual berikut.

4.1 public.whatsapp_contact

Kolom

Fungsi

id

ID kontak

wa_id

WhatsApp ID

profile_name

Nama profil

phone_number

Nomor telepon

last_seen_at

Terakhir terlihat

created_at

Waktu dibuat

updated_at

Waktu diperbarui

4.2 public.whatsapp_messages

Kolom

Fungsi

id

ID pesan internal

contact_id

Relasi ke kontak

meta_message_id

ID pesan Meta

from_number

Pengirim

to_number

Penerima

direction

Arah pesan

message_type

Jenis pesan

text_body

Isi teks

status

Status pesan

message_timestamp

Waktu pesan

status_timestamp

Waktu perubahan status

media_id

ID media Meta

meta_payload

Payload asli Meta

created_at

Waktu dibuat

updated_at

Waktu diperbarui

idempotency_key

Kunci idempotensi

4.3 public.whatsapp_message_status_events

Kolom

Fungsi

id

ID event

meta_message_id

ID pesan Meta

status

Status event

status_timestamp

Waktu status

recipient_id

ID penerima

errors

Informasi error

payload

Payload event

processed_at

Waktu pemrosesan

created_at

Waktu dibuat

4.4 Relasi data

whatsapp_contact.id berhubungan dengan whatsapp_messages.contact_id.

whatsapp_messages.meta_message_id berhubungan secara logis dengan whatsapp_message_status_events.meta_message_id.

Gunakan relasi aktual database. Jangan membuat relasi baru atau mengubah struktur tabel.

5. Edge Functions Source of Truth

Tiga Edge Functions berikut sudah tersedia dan aktif.

5.1 whatsapp-webhook

Versi: 8

Tanggung jawab:

Menerima webhook dari Meta WhatsApp Cloud API.

Menangani verifikasi webhook melalui GET.

Memvalidasi signature menggunakan WHATSAPP_APP_SECRET.

Memproses pesan masuk.

Menyimpan atau memperbarui kontak.

Menyimpan pesan masuk.

Menyimpan event status pesan.

Memproses status pesan yang tertunda.

Menangani status sent, delivered, read, dan failed.

Aturan aplikasi:

Tidak memanggil Edge Function ini dari UI.

Tidak mengirim webhook buatan dari frontend.

Data yang sudah diproses dibaca melalui Supabase.

5.2 whatsapp-messages

Versi: 8

Function ini menjadi endpoint data utama untuk aplikasi.

GET endpoint

Action

Fungsi

Penggunaan

health

Pemeriksaan layanan

Ya

contacts

Mengambil kontak

Ya

messages

Mengambil pesan

Ya

Contoh endpoint:

/functions/v1/whatsapp-messages?action=health

/functions/v1/whatsapp-messages?action=contacts

/functions/v1/whatsapp-messages?action=messages

Parameter pagination:

limit

offset

Filter kontak:

id

wa_id

Filter pesan:

id

contact_id

status

Batas pagination:

Default limit: 50.

Minimum limit: 1.

Maximum limit: 100.

Response data menggunakan format:

data

limit

offset

POST endpoint yang tersedia tetapi tidak boleh digunakan aplikasi:

upsert_contact

create_contact

create_message

send_text

send_message

PATCH endpoint yang tersedia tetapi tidak boleh digunakan aplikasi:

Update kontak.

Update pesan.

DELETE endpoint yang tersedia tetapi tidak boleh digunakan aplikasi:

Delete kontak.

Delete pesan.

Ketentuan: aplikasi hanya menggunakan GET dari Edge Function ini.

5.3 whatsapp-api-request-mcp

Versi: 9

Function ini menyediakan MCP Server dengan dua tools:

list_requests

Membaca katalog request dari public.api_requests.

Mendukung filter collection.

Menampilkan nama request, collection, method, endpoint, required variables, dan verification status.

Bersifat read-only.

execute_request

Menjalankan request yang dipilih terhadap Meta Graph API.

Mendukung method GET, POST, dan DELETE sesuai validasi function.

Menggunakan WhatsApp Access Token dari Supabase Secrets.

Dapat mengirim pesan atau mengubah state di Meta.

Ketentuan aplikasi:

Tidak mengintegrasikan MCP Server ini ke UI.

Tidak memanggil execute_request.

Tidak menjalankan request Meta dari Gemini Canvas.

Tidak membaca atau menampilkan credential server.

6. Integrasi Data Aplikasi

6.1 Mengambil data kontak

Gunakan:

whatsapp-messages?action=contacts

Tampilkan data:

id

wa_id

profile_name

phone_number

last_seen_at

6.2 Mengambil data pesan

Gunakan:

whatsapp-messages?action=messages

Tampilkan data:

id

contact_id

meta_message_id

from_number

to_number

direction

message_type

text_body

status

message_timestamp

status_timestamp

media_id

Gunakan contact_id untuk mengelompokkan pesan ke kontak terkait.

6.3 Mengambil status pesan

Baca whatsapp_message_status_events secara langsung melalui Supabase Client.

Gunakan:

meta_message_id

status

status_timestamp

errors

processed_at

Data status pesan dapat digunakan untuk menampilkan detail riwayat perubahan status.

7. Supabase Realtime

Realtime digunakan pada ketiga tabel:

whatsapp_contact

whatsapp_messages

whatsapp_message_status_events

Event:

INSERT

UPDATE

DELETE

Ketentuan:

Ambil data awal menggunakan GET Edge Function atau SELECT Supabase.

Buat subscription Realtime.

Perbarui daftar percakapan ketika pesan baru masuk.

Perbarui detail percakapan ketika pesan berubah.

Perbarui status pesan ketika event status baru diterima.

Hindari subscription ganda.

Bersihkan subscription ketika komponen dilepas.

Tangani reconnect dan kegagalan subscription.

Realtime hanya digunakan untuk menerima perubahan data.

8. Struktur UI

8.1 App Layout

Header

Main Content

Bottom Navigation

8.2 Chats Page

Menampilkan:

Daftar kontak yang memiliki percakapan.

Nama kontak.

Nomor telepon.

Pesan terakhir.

Waktu pesan terakhir.

Status pesan terakhir jika tersedia.

Fitur:

Membuka detail percakapan.

Memperbarui daftar secara realtime.

Menampilkan empty state jika tidak ada percakapan.

8.3 Chat Detail Page

Menampilkan:

Identitas kontak.

Riwayat pesan.

Pesan masuk dan keluar.

Waktu pesan.

Status pesan.

Jenis pesan.

Aturan tampilan:

Pesan inbound ditampilkan di sisi kiri.

Pesan outbound ditampilkan di sisi kanan.

Urutan pesan mengikuti message_timestamp.

Status pesan ditampilkan sesuai data aktual.

Pesan media ditampilkan berdasarkan metadata yang tersedia.

Jika media tidak dapat diambil atau tidak memiliki URL yang tersedia, tampilkan placeholder sesuai jenis media. Jangan mengarang URL media.

8.4 Settings Page

Menampilkan:

Status koneksi Supabase.

Status layanan whatsapp-messages.

Status subscription Realtime.

Informasi versi aplikasi.

Tidak menyediakan pengaturan backend.

8.5 Bottom Navigation

Chats

Settings

9. Mode READ ONLY

Frontend tidak boleh melakukan operasi:

INSERT.

UPDATE.

DELETE.

TRUNCATE.

Mengirim pesan WhatsApp.

Membuat kontak.

Mengubah kontak.

Menghapus kontak.

Mengubah pesan.

Menghapus pesan.

Menjalankan MCP execute_request.

Frontend hanya diperbolehkan:

GET melalui whatsapp-messages.

SELECT melalui Supabase Client.

Subscribe melalui Supabase Realtime.

Catatan: Database saat ini memberikan CRUD publik kepada role anon dan authenticated. Pembatasan READ ONLY merupakan aturan aplikasi frontend, bukan jaminan keamanan database.

10. UI/UX Requirements

Mobile-only interface.

Tidak mendukung zoom.

Tampilan menyerupai WhatsApp.

Navigasi mudah digunakan dengan satu tangan.

Menggunakan system font.

Menggunakan Lucide Icons jika tersedia.

Layout memenuhi tinggi layar.

Tidak menggunakan mock data sebagai pengganti backend.

Loading state.

Empty state.

Error state.

Connection state.

Realtime connection state.

11. React Architecture

Seluruh aplikasi berada dalam satu App.jsx.

Menggunakan React Hooks.

Menggunakan @supabase/supabase-js.

Memisahkan fungsi fetch, subscription, dan rendering secara terstruktur di dalam file.

Menghindari fetch berulang yang tidak diperlukan.

Menggunakan cleanup pada useEffect.

Menghindari duplikasi event listener.

Menangani error dan loading secara konsisten.

12. Alur Kerja Aplikasi

Pengguna membuka Gemini Canvas.

React menjalankan App.jsx.

Supabase Client diinisialisasi.

Aplikasi memeriksa koneksi Supabase.

Aplikasi memeriksa layanan whatsapp-messages.

Aplikasi mengambil daftar kontak.

Aplikasi mengambil daftar pesan.

Aplikasi mengambil event status yang diperlukan.

Aplikasi menampilkan daftar percakapan.

Aplikasi membuat subscription Realtime.

Meta mengirim pesan baru ke webhook.

whatsapp-webhook memproses dan menyimpan pesan.

Supabase Realtime mengirim perubahan ke aplikasi.

Aplikasi memperbarui tampilan.

Pengguna membuka percakapan untuk membaca riwayat pesan.

13. Keamanan dan Batasan

Tidak menempatkan secret backend di frontend.

Tidak menempatkan WhatsApp Access Token di frontend.

Tidak memanggil endpoint POST, PATCH, atau DELETE.

Tidak menjalankan MCP tool dari UI.

Tidak mengubah konfigurasi RLS.

Tidak mengubah database.

Tidak mengubah Edge Functions.

Tidak menambahkan autentikasi baru dalam scope requirement ini.

Catatan audit keamanan: Ketiga Edge Functions saat ini menggunakan verify_jwt=false. Khususnya, whatsapp-messages menyediakan operasi pengiriman pesan dan CRUD melalui HTTP. Karena itu, pembatasan READ ONLY di frontend tidak melindungi endpoint tersebut dari pemanggilan langsung oleh pihak lain. Perbaikan keamanan backend merupakan pekerjaan terpisah dan tidak boleh dilakukan tanpa requirement serta persetujuan tersendiri.

14. Di Luar Scope

Mengirim pesan WhatsApp.

Membalas pesan.

Mengirim media.

Mengelola kontak.

Menghapus percakapan.

Mengedit pesan.

Menjalankan API request Meta.

Mengelola template WhatsApp.

Mengubah Supabase database.

Mengubah Edge Functions.

Membuat tabel atau Edge Function baru.

Membuat sistem autentikasi baru.

15. Acceptance Criteria

Database

Data kontak berhasil dibaca.

Data pesan berhasil dibaca.

Event status berhasil dibaca.

Relasi kontak dan pesan sesuai database.

Edge Functions

Health check whatsapp-messages berhasil.

GET contacts berhasil.

GET messages berhasil.

Pagination berfungsi.

Filter kontak berfungsi.

Filter pesan berfungsi.

Frontend tidak memanggil POST, PATCH, atau DELETE.

Realtime

Subscription kontak berjalan.

Subscription pesan berjalan.

Subscription status berjalan.

Pesan baru muncul tanpa refresh manual.

Perubahan status memperbarui UI.

Tidak ada subscription ganda.

Cleanup subscription berjalan.

UI

Chats Page berjalan.

Chat Detail Page berjalan.

Settings Page berjalan.

Loading state tersedia.

Empty state tersedia.

Error state tersedia.

Mobile layout berjalan.

Tidak ada mock data sebagai pengganti data backend.

16. Source of Truth

Supabase Project: apple-trx
Project ID: kvqukqlyzhokwmkyntad

Database:

public.whatsapp_contact

public.whatsapp_messages

public.whatsapp_message_status_events

Edge Functions:

whatsapp-webhook — v8

whatsapp-messages — v8

Seluruh implementasi wajib mengikuti schema database dan source code Edge Functions aktual. Tidak boleh mengarang kolom, endpoint, parameter, atau response.

Akhir requirement v1.1
Status: Siap untuk tahap audit akhir dan persetujuan implementasi.
