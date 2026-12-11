const bcrypt = require('bcrypt');
const { query } = require('../../src/config/database');
const { runMigrations } = require('../migrations/runMigrations');

async function seedDatabase() {
  try {
    await runMigrations();
    console.log('Seeding database...');

    // Check if users exist
    const userCheck = await query('SELECT COUNT(*) FROM users');
    if (parseInt(userCheck.rows[0].count) > 0) {
      console.log('Database already seeded.');
      return;
    }

    const hashedPassword = await bcrypt.hash('Password123!', 10);

    // 1. Insert Users
    const adminRes = await query(
      `INSERT INTO users (name, email, password, role, bio) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      ['Admin Zion Académie', 'admin@learnspace.com', hashedPassword, 'admin', 'Administrateur principal de la plateforme']
    );
    const adminId = adminRes.rows[0].id;

    const teacherRes = await query(
      `INSERT INTO users (name, email, password, role, bio) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      ['Prof. Jean Dupont', 'teacher@learnspace.com', hashedPassword, 'teacher', 'Expert en développement web et technologies modernes']
    );
    const teacherId = teacherRes.rows[0].id;

    const studentRes = await query(
      `INSERT INTO users (name, email, password, role, bio) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      ['Thomas Étudiant', 'student@learnspace.com', hashedPassword, 'student', 'Passionné par l\'apprentissage en ligne']
    );
    const studentId = studentRes.rows[0].id;

    // 2. Insert Categories
    const cat1 = await query(
      `INSERT INTO categories (name, slug, description, icon) VALUES ($1, $2, $3, $4) RETURNING id`,
      ['Développement Web', 'developpement-web', 'Apprenez HTML, CSS, JavaScript, React et Node.js', 'code']
    );
    const catId1 = cat1.rows[0].id;

    const cat2 = await query(
      `INSERT INTO categories (name, slug, description, icon) VALUES ($1, $2, $3, $4) RETURNING id`,
      ['Design UI/UX', 'design-ui-ux', 'Maîtrisez Figma, Adobe XD et les principes du design moderne', 'design']
    );
    const catId2 = cat2.rows[0].id;

    // 3. Insert Courses
    const course1 = await query(
      `INSERT INTO courses (title, slug, description, level, category_id, teacher_id, price, image) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        'Maîtriser React de zéro à expert',
        'maitriser-react-zero-expert',
        'Formation complète sur React, Hooks, Router, Context et Redux.',
        'Intermédiaire',
        catId1,
        teacherId,
        49.99,
        '/assets/course-react.webp'
      ]
    );
    const courseId1 = course1.rows[0].id;

    const course2 = await query(
      `INSERT INTO courses (title, slug, description, level, category_id, teacher_id, price, image) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        'HTML & CSS Avancé - Responsive Design',
        'html-css-avance-responsive-design',
        'Construisez des interfaces web modernes, adaptatives et accessibles.',
        'Débutant',
        catId1,
        teacherId,
        29.99,
        '/assets/course-html-css.svg'
      ]
    );
    const courseId2 = course2.rows[0].id;

    // 4. Insert Modules & Lessons for Course 1
    const mod1 = await query(
      `INSERT INTO modules (course_id, title, "order") VALUES ($1, $2, $3) RETURNING id`,
      [courseId1, 'Introduction à React', 1]
    );
    const modId1 = mod1.rows[0].id;

    await query(
      `INSERT INTO lessons (module_id, title, content, video_url, duration, "order") VALUES ($1, $2, $3, $4, $5, $6)`,
      [modId1, 'Qu\'est-ce que React ?', 'Découvrez les fondamentaux de React et le DOM virtuel.', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 15, 1]
    );
    await query(
      `INSERT INTO lessons (module_id, title, content, video_url, duration, "order") VALUES ($1, $2, $3, $4, $5, $6)`,
      [modId1, 'JSX et Composants', 'Apprenez à créer vos premiers composants et à utiliser JSX.', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 25, 2]
    );

    // 5. Enrollments
    await query(
      `INSERT INTO enrollments (user_id, course_id, progress, completed) VALUES ($1, $2, $3, $4)`,
      [studentId, courseId1, 50, false]
    );

    console.log('Database seeding completed successfully!');
  } catch (error) {
    console.error('Seeding failed:', error);
  }
}

seedDatabase();
