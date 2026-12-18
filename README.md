tested
# To Do's
Integrate dark mode and system recognizing css

Finalize cart actions for search as well as balance updates that send user to order status

Create Pages for Vendors and Administrators

Once balance and order status is created, create overview page for indes.html

Standardize account features for login and logout on all pages within the header

Expand and finalize the account page to include all necessary information

## Maybe:

Change how the search function operates to be closer to the previous figma screen.

# CampusFoodLink

Welcome to the CampusFoodLink repository! Think of this GitHub repository as a shared project folder with automatic version history. Everything we put in here automatically builds and updates our live website.

1. How Our Project Is Organized

When you open the repository, you will see these main files and folders:
• index.html (and other .html / .css files): The visual webpages that visitors see on the site.
• schema.sql: The blueprint for our PostgreSQL database. Anyone building or updating database tables puts their CREATE TABLE code in here.
• api/ folder: Small backend scripts that safely connect our webpages to the Neon database without exposing passwords.
• package.json: Lists the background tools our site needs to run (do not delete this).

2. How to Add or Edit Files (No Coding Tools Required)

You do not need to install anything on your computer to contribute. You can edit and upload files right in your web browser:

To edit an existing file (like schema.sql or index.html):

1. Click on the file name in the repository list.
2. Click the pencil icon (Edit this file) in the top-right corner of the file box.
3. Make your changes.
4. Click the green Commit changes... button, type a short note explaining what you changed (e.g., "Added food_listings table"), and click Commit changes.

To upload files from your computer (HTML, CSS, images, or SQL):

1. On the main repository page, click Add file > Upload files.
2. Drag and drop your files into the box.
3. Click Commit changes at the bottom.

3. Golden Rules So We Don't Overwrite Each Other

• Always leave a short commit message when saving changes so teammates know what you updated.
• Never paste database passwords or secret keys into HTML, JS, or SQL files—those are stored safely behind the scenes on our hosting server.
• Wait ~30 seconds after committing: Every time anyone saves a change to main, our live site updates automatically.

# Link to Dev Site
https://campusfoodlink.vercel.app/
