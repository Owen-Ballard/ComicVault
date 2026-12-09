# ComicVault

ComicVault is a web application that allows users to discover comic books and manage their personal comic book collections.

## Live Website

https://owen-ballard.github.io/ComicVault/

## Features 

- Github OAuth authentication
- Featured comic books
- Comic book search using the Metron API
- Filtering by issue number
- Adding and removing comics from a personal collection
- Read and unread tracking
- Collection searching, filtering, and sorting
- Persistent database storage
- Responsive dark-themed interface

## Technologies Used

- React
- TypeScript
- Vite
- Bootstrap
- CSS
- Supabase
- PostgreSQL
- Supabase Edge Functions
- Metron API
- GitHub OAuth

## Running Locally

Install dependencies: 

`npm install`

Configure the following environment variables in a `.env.local` file:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Start the development server:

`npm run dev`

The application requires a configured Supabase database, GitHub authentication, and the deployed search-comics Edge Function with a Metron API token.

## Author

Owen Ballard

University of South Dakota

CSC 401 - Rich Internet Applications

Fall 2026 Final Project