/**
 * Every string the user reads lives here, so wording is easy to change.
 * Keep the tone of the design canvas: plain, warm, short. Sentence case for
 * body copy; the display face does its own uppercasing.
 */

export const copy = {
  dock: {
    /** e.g. "UP NEXT · AFTER LUNCH" — the display face uppercases it anyway. */
    upNextAnchor: (anchor: string) => `Up next · ${anchor}`,
    upNextTime: (time: string) => `Up next · ${time}`,
    upNextAnytime: 'Up next \u00b7 anytime today',
    /**
     * The same moment without the "up next", for a habit you picked off the
     * timeline yourself. Calling something up next when you deliberately
     * reached past it to something else is just untrue.
     */
    pickedAnchor: (anchor: string) => anchor,
    pickedTime: (time: string) => time,
    pickedAnytime: 'Anytime today',
    /** e.g. "Lunch Loop · 1 of 3 done today" */
    crewProgress: (crew: string, done: number, total: number) =>
      `${crew} · ${done} of ${total} done today`,
    soloProgress: (done: number, total: number) =>
      `${done} of ${total} done today`,
    allDone: 'All done today. Nice stack.',
    checkInLabel: (habit: string) => `Check in: ${habit}`,
    checkedInLabel: (habit: string) => `Checked in: ${habit}`,
    tabs: {
      today: 'Home',
      myDay: 'My Day',
      notes: 'Notes',
      crews: 'Crews',
      progress: 'Progress',
      you: 'You',
    },
    // The ＋ in the middle of the dock and what tumbles out of it.
    add: 'Add',
    closeAdd: 'Close',
    brainDump: 'Brain dump',
    brainDumpBody: 'Talk or type. Tsumiki sorts it.',
    pro: 'PRO',
    note: 'Note',
    habit: 'Habit',
    todo: 'To-do',
  },

  today: {
    doneCount: 'Done',
    upNext: 'Up next',
    allCrews: 'All crews',
    checkIn: 'Check in',
    checkedIn: 'Checked in',
    checkInLabel: (habit: string) => `Check in: ${habit}`,
    undoCheckIn: 'Undo check-in',
    undo: '\u00b7 Undo',
    editLabel: (habit: string) => `Edit ${habit}`,
    anytime: 'Anytime today',
    done: 'Done',
    open: 'Not yet',
    streakDays: (days: number) => `${days} day${days === 1 ? '' : 's'}`,
    allDone: 'Everything done today. Nice stack.',
    upNextLabel: 'Next up',
    everything: 'Everything today',
    bringForward: (habit: string) => `Bring ${habit} to the front`,
    afterAnchor: (anchor: string) => `After ${anchor}`,
    atTime: (time: string) => `At ${time}`,
    foldedAway: (count: number) => `${count} done`,
    leftToday: (count: number) => `${count} left`,
    showDone: 'Show them',
    hideDone: 'Hide them',
    fanHint: 'Swipe either way through the day',
    cardOf: (index: number, total: number) => `${index} / ${total}`,
    missed: 'Missed',
    later: 'Later',
    doneTag: 'Done',
    nothingLeft: 'Nothing left today.',
    anytimeShort: 'Anytime',
    emptyTitle: 'Nothing stacked yet',
    emptyBody: 'Add your first habit and it will show up here, hanging off a moment you already have.',
    addHabit: 'Add a habit',
    newHabit: 'New habit',
    backToToday: 'Back to today',
    viewingPast: 'You can still check in on a day you missed.',
    loadFailed: 'Could not load today. Pull down to try again.',
  },

  auth: {
    title: 'Build habits\nwith your\npeople.',
    blurb:
      'Stack new habits onto the routine you already have. Do them with friends who notice when you don\u2019t.',
    // The welcome page does the explaining, so this screen only has to get
    // someone in. Apple first, because it is one tap and no inbox.
    headline: 'Welcome to\nTsumiki',
    headlineBack: 'Welcome\nback',
    emailMeCode: 'Email me a code',
    useMyPassword: 'Use my password',
    firstTime: 'First time building your day?',
    alreadyUser: 'Already a user?',
    startHere: 'Start here',
    signInHere: 'Sign in',
    useEmail: 'Use email instead',
    // Present but not advertised: nobody is offered a password here, and
    // nobody can make one. It exists so an account can be signed into
    // without an inbox, which App Review needs and a video could not give.
    usePassword: 'Use a password instead',
    forgotPassword: 'Forgotten your password?',
    useCode: 'Email me a code instead',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Your password',
    signIn: 'Sign in',
    wrongPassword: 'That email and password do not match an account.',
    emailLabel: 'Email address',
    emailPlaceholder: 'you@example.com',
    sendLink: 'Send me a code',
    sending: 'Sending\u2026',
    linkSent: (email: string) =>
      `Check ${email} \u2014 the link signs you straight in. It lasts an hour.`,
    codeSent: (email: string) => `We sent a code to ${email}. It lasts an hour.`,
    codeLabel: 'Code from the email',
    codePlaceholder: '000000',
    verify: 'Sign in',
    verifying: 'Checking\u2026',
    resend: 'Send another code',
    resent: 'Sent. Check your email again \u2014 including spam.',
    // The button says how long it will be, so nobody presses it into silence.
    resendIn: (seconds: number) => `Send another code in ${seconds}s`,
    tooSoon: (seconds: number) =>
      `One code at a time. Try again in ${seconds}s \u2014 the last one is still good.`,
    codeTooShort: 'That looks too short \u2014 enter the whole code from the email.',
    codeWrong: 'That code is not right. Check the email and try again.',
    codeExpired: 'That code has expired or was already used. Ask for another.',
    linkAlsoWorks: 'The link in the same email works too.',
    useAnotherEmail: 'Use a different email',
    appleFailed:
      'Apple could not sign you in. Check you are signed in to your Apple Account on this device, then try again \u2014 or use your email instead.',
    appleHint: 'Sign in with Apple needs a development build; it does not work in Expo Go.',
    invalidEmail: 'That does not look like an email address.',
    genericError: 'Something went wrong. Try again in a moment.',
    notConfigured:
      'Supabase is not connected yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart the dev server.',
    signingIn: 'Signing you in\u2026',
    linkExpired: 'That link has already been used, or it expired. Ask for a new one.',
    signOut: 'Sign out',
    deleteTitle: 'Delete your account',
    deleteBody:
      'Removes your account and everything in it: habits, routine, check-ins, nudges and crew memberships. There is no undo and no way to get it back.',
    deleteCrews:
      'A crew you started ends for everyone in it, because it is built on your habit. Crews you joined carry on without you.',
    deleteAction: 'Delete my account',
    deleteConfirm: 'Yes, delete everything',
    deleteFailed: 'Could not delete the account. Try again.',
    cancel: 'Cancel',
  },

  onboarding: {
    back: 'Back',
    skip: 'Skip',
    progress: (step: number, total: number) => `Step ${step} of ${total}`,
    done: 'Done',

    /** The first page anyone sees, before signing in. */
    welcome: {
      title: 'Plan your day.\nClear your head.',
      blurb: 'Your habits, to-dos and calendar on one timeline. Let’s build today together.',
      start: 'Let’s build my day',
      haveAccount: 'I already have an account',
    },

    /** One question a page, after signing in. */
    setup: {
      yourDay: 'Your day',
      tapToEdit: 'Tap any to edit or remove',
      remove: 'Remove',
      next: 'Next',
      saving: 'Building your day…',
      failed: 'Could not save your day. Try again.',
      day: {
        eyebrow: 'Your day',
        title: 'When does your day start and end?',
        wake: 'Wake up',
        bed: 'Bed',
      },
      moments: {
        eyebrow: 'Your moments',
        title: 'What’s already in your day?',
        blurb: 'Add up to 3, and pick a time for each.',
        addOwn: 'Add your own',
        ownPlaceholder: 'Name this moment',
      },
      habit: {
        eyebrow: 'Your habits',
        title: 'What habit do you want to commit to?',
        blurb: 'Pick the ones you want, and a time for each.',
        limit: 'Free includes 5 habits. Pro has no limit.',
        add: 'New habit',
        edit: 'Edit habit',
        writeOwn: 'Write my own',
        ownPlaceholder: 'Your habit',
      },
      todos: {
        eyebrow: 'Today’s to-dos',
        title: 'Anything to get done today?',
        blurb: 'Give one a time to put it on your day. They stay until they’re done.',
        limit: 'Free includes 5 to-dos. Pro has no limit.',
        placeholder: 'A to-do',
        addAnother: 'Add a to-do',
        add: 'New to-do',
        edit: 'Edit to-do',
        anyTime: 'Any time',
        section: 'To-do',
      },
      calendar: {
        eyebrow: 'Your calendar',
        title: 'Add your calendar?',
        blurb: 'See meetings and appointments on your timeline. Tsumiki only reads them.',
        add: 'Add my calendar',
        included: 'Included with Pro',
        pro: 'PRO',
        build: 'Build my day',
      },
    },

    profile: {
      eyebrow: 'You',
      title: 'Who should\nwe call you?',
      blurb: 'Your crew sees this name and this face. Nothing else about you is shared.',
      nameLabel: 'Your name',
      namePlaceholder: 'First name is plenty',
      nameMissing: 'Pick something for your crew to call you.',
      faceLabel: 'Pick a face',
      faceHint: 'Or leave it and your initials do the job.',
      initials: 'Initials',
      pickEmoji: (emoji: string) => `Use ${emoji} as your face`,
      pickInitials: 'Use my initials instead',
      colourLabel: 'And a colour',
      pickColour: (index: number) => `Colour ${index + 1}`,
      next: 'That\u2019s me',
      saving: 'Saving\u2026',
      failed: 'Could not save that. Try again.',
    },

  },

  newHabit: {
    titleNew: 'New habit',
    titleEdit: 'Edit habit',
    cancel: 'Cancel',
    lands: 'Lands on My Day',
    iWill: 'I will\u2026',
    namePlaceholder: '15 min walk',
    when: 'When',
    modeAfter: 'After ___',
    modeAfterSub: 'Stack it',
    modeAt: 'At a time',
    modeAtSub: 'Set a clock',
    modeAny: 'Anytime',
    modeAnySub: 'Any time of day',
    afterYou: 'After you\u2026',
    atTime: 'At',
    whichDays: 'Which days?',
    everyDay: 'Every day',
    weekdays: 'Weekdays',
    weekends: 'Weekends',
    needDay: 'Pick at least one day.',
    dayName: (day: number) =>
      ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day] ?? '',
    color: 'Colour',
    doItWith: 'Do it with',
    solo: 'Solo',
    /**
     * This used to say crews arrived in a later build step. They arrived. The
     * screen still does not start one — that happens on the Crews tab — but
     * "not here" and "not built" are different things to tell someone, and the
     * second one was a lie about a finished feature.
     */
    crewsLater: 'A habit starts solo. Turn it into a crew from the Crews tab \u2014 same habit, up to five of you, one streak.',
    save: 'Add to my day',
    saveEdit: 'Save changes',
    archive: 'Archive this habit',
    archived: 'Archived. It keeps its history and stops showing up.',
    needName: 'Give it a name first.',
    needAnchor: 'Pick the moment it stacks onto.',
    noAnchors: 'You have no moments yet. Set your routine first.',
    /** The live sentence under the name field. */
    previewAfter: (anchor: string, name: string) => `${anchor} \u2192 ${name}`,
    previewAt: (time: string, name: string) => `${time} \u2192 ${name}`,
    previewAny: (name: string) => `Anytime today \u2192 ${name}`,
  },

  nudge: {
    /** The presets from the brief, in order. */
    presets: ['Walk time!', 'You\u2019re the last one', 'Don\u2019t leave us hanging', 'Streak\u2019s on you'],
    sendTitle: (name: string) => `Nudge ${name}`,
    sendSub: (moment: string, left: number) =>
      `${moment} \u00b7 ${left} left to keep the streak`,
    pick: 'Pick a nudge',
    writeYourOwn: 'Write your own',
    customPlaceholder: 'Say something short',
    rule: 'One nudge per friend per day. It lands at their moment, not before.',
    send: 'Send nudge',
    sent: 'Nudge sent',
    already: 'You have already nudged them today.',
    notAllowed: 'They have checked in already \u2014 nothing to nudge about.',
    nudge: 'Nudge',
    nudged: 'Nudged',
    cancel: 'Cancel',

    /** The received side. */
    inbox: (count: number) => `${count} nudge${count === 1 ? '' : 's'} for you`,
    from: (name: string) => `${name} nudged you`,
    openTitle: (name: string) => `${name}, the streak\u2019s on you.`,
    didIt: 'Did it? Check in',
    headingOut: 'Heading out now',
    onTheWay: (name: string) => `${name}\u2019s on the way`,
    youAreOnTheWay: 'You\u2019re on the way',
    skipToday: 'Skip today',
    streakSaved: 'Streak saved',
    thanks: 'Say thanks',
    thanksForPush: 'Thanks for the push',
    sameTimeTomorrow: 'Same time tmrw',
    thanked: 'Thanks sent',
  },

  invite: {
    title: 'Bring your crew',
    spots: (taken: number) => `${taken} of 5 spots`,
    whatTheyGet: 'What they\u2019ll get',
    share: 'Send invite',
    linkLabel: 'Join the crew',
    copyHint: 'The link works for seven days, or until the crew is full.',
    universalLinksLater:
      'The link needs the Tsumiki domain set up before it opens the app from a browser. Until then, share it with someone who already has the app.',
    full: 'This crew is full.',
    failed: 'Could not make an invite link.',

    joinTitle: (crew: string) => `Join ${crew}`,
    invitedBy: 'You\u2019ve been invited',
    yourMoment: 'You\u2019ll do it after\u2026',
    join: 'Join the crew',
    notNow: 'Not now',
    signInToJoin: 'Sign in to join',
    signInBlurb: 'Make an account first and we\u2019ll bring you straight back here.',
    notFound: 'That invite link has expired, or it never existed.',
    crewFull: 'This crew already has five people in it.',
    alreadyIn: 'You\u2019re already in this crew.',

    joinedTitle: 'You\u2019re in.',
    joinedBody: (crew: string, count: number) =>
      `${crew} is ${count} strong. Everyone can see you joined.`,
    firstCheckIn: 'First check-in',
    seeMyDay: 'See my day',
  },

  safety: {
    report: 'Report',
    block: 'Block',
    blockName: (name: string) => `Block ${name}`,
    reportTitle: 'Report this',
    reportBody:
      'Tell us what is wrong with it. Reports are read and acted on within 24 hours, and the person is not told who reported them.',
    reasonPlaceholder: 'What is wrong with it?',
    send: 'Send report',
    sent: 'Reported. Thank you \u2014 we will look at it within 24 hours.',
    blockTitle: (name: string) => `Block ${name}?`,
    blockBody:
      'They will not be able to nudge you, and their nudges stop arriving. You stay in any crew you share; leave it separately if you want out.',
    blockConfirm: 'Block them',
    blocked: 'Blocked',
    unblock: 'Unblock',
    blockedTitle: 'Blocked people',
    blockedEmpty: 'You have not blocked anyone.',
    cancel: 'Cancel',
    failed: 'That did not go through. Try again.',
    terms: 'Terms and community rules',
  },

  crews: {
    rename: 'Rename',
    renameTitle: 'Name this crew',
    renameSave: 'Save',
    renameCancel: 'Cancel',
    title: 'Crews',
    groupStreak: 'Group streak',
    best: (days: number) => `Best: ${days}`,
    daysStrong: (days: number) => (days === 1 ? 'Day strong' : 'Days strong'),
    startToday: 'Start it today',
    sameHabit: (habit: string) => `${habit}. Same habit, everyone\u2019s own anchor.`,
    crewLine: (inCount: number, total: number) =>
      `${inCount} of ${total} checked in today`,
    /**
     * "2/5 crew" sat a thumb's width from "Crew \u00b7 2 of 2 in". Both read as
     * two-of-something and they counted different things \u2014 one the people in
     * the crew, the other the people who had turned up today. Each now says
     * which it means.
     */
    spots: (count: number) => `${count} of 5 members`,
    // Someone who has not told us their name yet. Reached more often than it
    // looks: a name is only asked for once, and Apple withholds it entirely
    // when someone declines to share it.
    someone: 'Someone',
    memberIn: 'In',
    memberNotYet: 'Not yet',
    you: 'You',
    checkIn: 'Check in',
    checkedIn: 'Checked in',
    graceUsed: 'One miss, back tomorrow keeps it alive',
    // Removing somebody is dated rather than immediate: the database sets
    // left_on to tomorrow in their time zone. So today still counts for them,
    // which is what stops a crew rescuing its streak by removing whoever just
    // broke it. The spot, though, frees up at once. All three are said here
    // because people expect "removed" to mean one instant thing.
    remove: 'Remove',
    removeTitle: (name: string) => `Remove ${name}?`,
    removeBody:
      'Today still counts for them. From tomorrow they are out of the streak, and the spot opens up now.',
    removeConfirm: 'Remove them',
    removeKeep: 'Keep them',
    removeFailed: 'Could not remove them. Try again.',
    leave: 'Leave this crew',
    back: 'Back',
    invite: 'Invite',

    emptyTitle: 'No crews yet',
    emptyBody:
      'A crew is 2 to 5 people doing the same habit, each at their own moment, sharing one streak.',
    startCrew: 'Start a crew',
    pickHabit: 'Which habit?',
    noSoloHabits: 'Every habit you have is already in a crew. Add another one first.',
    nameIt: 'Name the crew',
    namePlaceholder: 'Lunch Loop',
    create: 'Create crew',
    needName: 'Give the crew a name.',
    cancel: 'Cancel',
  },

  hints: {
    dismiss: 'Got it',
    /** The dock's pips are the only undiscoverable thing the walkthrough skips. */
    /**
     * Onboarding used to end on a page whose only job was one check-in. Two
     * readers found it unnecessary and one of them could not tell the button
     * was working, so the page went and the tap stayed: this points at the
     * same orb, on the real screen, with nothing in the way.
     */
    firstCheckIn:
      'One tap on the circle checks a habit off. Try it \u2014 you can undo it straight after if you have not actually done it.',
    /**
     * The rule the whole app runs on, and the page that used to explain it has
     * gone. It arrives the first time there is a check-in to explain it
     * against, which is the first moment it means anything.
     */
    streakRule:
      'Tomorrow, at the moment you picked, Tsumiki will nudge you. Miss a day and you get it back \u2014 miss two in a row and the streak starts again.',
    /** The reviewer's exact complaint: rings, a wall and a line, unexplained. */
    progressViews:
      'Week is every habit against every day, so a gap is obvious. Month is the shape over time. Overall is the whole record.',
  },

  habitStats: {
    back: 'Progress',
    // A screen that cannot find its habit used to render a bare Back button,
    // which is also exactly what it rendered while it was still loading. Two
    // very different situations wearing the same face, and the failing one
    // invisible to whoever it happened to.
    loading: 'Looking it up\u2026',
    missingTitle: 'This habit is not here',
    missingBody:
      'It may have been archived, or it belongs to another account. Go back to Progress and open it from the list.',
    done: 'Done',
    run: 'Run',
    best: 'Best',
    /** The calendar of the period being looked at. */
    theDays: 'The days',
    /**
     * Which weekdays it dies on. byWeekday has always been computed and has
     * never been shown — for a habit at a quarter, the day it falls over on is
     * the most useful thing the app knows about it.
     */
    whereItFalls: 'Where it falls over',
    /** The chart is meaningless without saying what the bars measure. */
    whereItFallsSub: 'How often you keep it, by day of the week, over the last twelve weeks.',
    /** A weekday the habit never runs on is not nought per cent, it is nothing. */
    noneOnDay: '\u2014',
    noPattern: 'No particular day is worse than the others.',
    /** One day or two — weekends are the common pair and worth naming as one. */
    worstDay: (days: string, rate: number) => `${days} is where it slips \u2014 ${rate}% kept.`,
    worstDays: (days: string, rate: number) => `${days} are where it slips \u2014 ${rate}% kept.`,
    edit: 'Edit habit',
    nothingDue: 'Nothing was due in this period.',
    everyDayKept: 'Every day kept.',
  },

  walkthrough: {
    /**
     * How, by doing it once.
     *
     * The carousel makes the case before sign-up; this closes the loop after
     * setup. A reader said the concept only made sense once they had used the
     * app — so this is one real check-in on a real habit, about a minute in,
     * rather than a week.
     */
    eyebrow: 'Last thing',
    title: 'Do it once,\nnow.',
    blurb:
      'The whole app is this one move. Tap the circle to check off your first habit \u2014 you can undo it straight after if you have not actually done it.',
    when: (moment: string) => `Yours is ${moment}`,
    doneTitle: 'That was it.',
    doneBlurb: (moment: string) =>
      `Tomorrow ${moment}, Tsumiki will nudge you, and one tap is all it takes. Miss a day and you get it back \u2014 miss two and the streak starts again.`,
    doneSolo:
      'Add a crew whenever you like and the streak becomes something the whole group keeps.',
    go: 'Take me in',
    skip: 'I will do it later',
  },

  paywall: {
    // Prices are not in here. They come from the store, because a hardcoded
    // figure is wrong the moment App Store Connect changes and wrong in every
    // country that is not the United States. These two are a last resort for
    // when the SDK is absent, and they say so by being vague about currency.
    annualPrice: '$29.99',
    monthlyPrice: '$3.99',
    lifetimePrice: '$99.99',
    perYear: '/ year',
    perMonth: '/ month',
    perLifetime: 'once',

    // Under TSUMIKI PRO. Pro people who open the screen from You are thanked.
    overTitle: 'Your whole day, with no limits.',
    browsingTitle: 'You have Pro. Thank you.',

    // What Pro adds, with Free's cap beside it. Only what the build actually
    // does, because App Review rejects a paywall that sells something missing. A crew
    // really does stop at five, enforced by a trigger on crew_members, so it
    // is never "unlimited".
    includes: [
      { title: 'AI brain dump', note: '' },
      { title: 'Unlimited habits', note: 'Free has 5' },
      { title: 'Unlimited to-dos', note: 'Free has 5' },
      { title: 'Crews with up to five friends', note: '' },
      { title: 'Your calendar on My Day', note: '' },
      { title: 'Early access to new features', note: '' },
    ],
    // The line under each price. The yearly one is the store's own per-month
    // figure; this is only its fallback.
    annualPerMonth: '$2.50',
    planSub: {
      monthly: 'per month',
      annual: (perMonth: string) => `${perMonth} a month`,
      lifetime: 'pay once',
    },
    save: (pct: number) => `\u2212${pct}%`,
    close: 'Close',
    pro: 'Pro',

    subscribe: 'Subscribe',
    // Inside the button, under Subscribe, only when StoreKit says this Apple ID gets it.
    trialBadge: (days: number) => `Includes a ${days}-day free trial`,
    // Only ever shown when StoreKit has confirmed this Apple ID is eligible.
    // An introductory offer is one per Apple ID per subscription group, for
    // ever, so a returning customer is charged at once and is not told otherwise.
    // Apple requires the length, the price after it and the renewal stated
    // together before the purchase. Built from the live offer, never a
    // constant, so the words cannot outlive what App Store Connect is set to.
    trialTerms: (days: number, price: string, per: string) =>
      `Start ${days} days free, then ${price} ${per.replace('/ ', 'a ')}. Auto-renews. Cancel any time in Settings. Payment is taken by Apple.`,
    subscribing: 'One moment\u2026',
    planName: { annual: 'Yearly', monthly: 'Monthly', lifetime: 'Lifetime' } as const,
    lifetimeTerms: 'One payment, Pro for good. Payment is taken by Apple.',
    /**
     * The only way out of the paywall, and only for somebody who has access
     * already.
     *
     * There were two before. "Not now" sat at the end of setting up, and
     * before that it read "Start my free 3 days" and was the button that took
     * no payment and started a clock of our own. Both are gone. A locked
     * person is never offered a dismiss at all, so the only people "Not now"
     * ever reached were people who already had access — including anyone who
     * had just that second paid, who was shown a button inviting them to
     * decline the thing they had bought and left on the screen until they
     * pressed it.
     */
    back: 'Back',
    continueFree: 'Continue to Tsumiki Free',
    // The way out for a new account, which has no Free to fall back to.
    // Apple requires account deletion to stay reachable.
    deleteAccount: 'Delete my account',
    restore: 'Restore',
    restoredNone: 'No earlier purchase found on this Apple ID.',
    failed: 'That did not go through. Nothing has been charged.',
    unavailable: 'The store is not reachable right now. Try again in a moment.',

    terms: 'Auto-renews. Cancel any time in Settings. Payment is taken by Apple.',
    // App Review guideline 3.1.2 wants both of these reachable from the paywall
    // itself, not only from a settings screen three taps away.
    termsLink: 'Terms of Use',
    privacyLink: 'Privacy Policy',
  },

  schedule: {
    newMoment: 'New moment',
    editMoment: 'Edit moment',
    dismiss: 'Close without saving',
    colour: 'Colour',
    colourOption: (hex: string) => `Colour ${hex}`,
    deleteTitle: (label: string) => `Delete ${label}?`,
    deleteEmpty: 'Nothing is stacked on it, so nothing else changes.',
    deleteMoves: (count: number) =>
      `${count} habit${count === 1 ? '' : 's'} stacked here. Deleting keeps ${count === 1 ? 'it' : 'them'}, moved to Anytime.`,
    deleteConfirm: 'Delete it',
    deleteFailed: 'Could not delete that moment. Try again.',
    endBeforeStart: 'It cannot end before it starts.',
    title: 'Your day',
    blurb:
      'The moments your habits stack onto. Give one an end time and it becomes a block, so the gaps around it are real.',
    add: 'Add a moment',
    label: 'What is it?',
    labelPlaceholder: 'Work',
    starts: 'Starts',
    ends: 'Ends',
    noEnd: 'Just a moment',
    save: 'Save',
    delete: 'Remove',
    deleteHint: 'Habits stacked on it keep going; they just need a new moment.',
    needLabel: 'Give it a name.',
    needLaterEnd: 'It has to end after it starts.',
    empty: 'Nothing in your day yet.',
    done: 'Done',
    /** e.g. "9:00 – 5:30 pm" */
    range: (start: string, end: string) => `${start} \u2013 ${end}`,
  },

  stats: {
    // The card at the top of Progress. "Habits done" and the ring deliberately
    // count different things — every check-in ever, against the share of times
    // a habit was due that it got done — so the labels have to carry the
    // difference the figures cannot.
    allTimeTitle: 'Overall habits done',
    allTimeOf: (due: number) => `Of ${due} time${due === 1 ? '' : 's'} a habit was due`,
    allTimeEmpty: 'Nothing has been due yet',
    allTimeDone: 'Habits done',
    allTimePerfect: 'Perfect days',
    allTimeTracked: 'Days tracked',

    needsWork: 'Needs work',
    goingWell: 'Going well',
    basedOn: (days: number) => `From the last ${days} days`,
    nothingToFix: 'Nothing is slipping right now. Check back after a rough week.',
    nothingGoingYet: 'No runs going yet. Three days in a row is where it starts.',
    openHabit: (name: string) => `Open ${name}`,
    doneOfDue: (done: number, due: number) => `${done} of ${due} days`,
    lately: (percent: number) => `${percent}% lately`,
    runDays: (days: number) => `${days} day run`,
    notDueToday: 'Not due today',
    everythingDone: 'Top line = everything done',
    advice: {
      stack: 'Floating with no cue. Stack it after something you already do.',
      dropDay: (weekday: string) =>
        `${weekday} are where this falls over. Drop that day and keep the rest.`,
      lighten: (anchor: string, load: number) =>
        `${anchor} is carrying ${load} habits. Move this one to a quieter moment.`,
      run: (days: number) => `${days} days straight. Leave this one alone.`,
      // The point is that the schedule was wrong, not the person. Name the
      // number they are already keeping and offer it back to them.
      /**
       * Carries this habit's own figures, because two habits that need the same
       * change used to get a letter-identical sentence. Side by side, correct
       * advice twice over reads as a copy-paste fault rather than as two
       * habits with the same problem.
       */
      easeOff: (from: number, to: number, kept: number, due: number) =>
        `Kept ${kept} of ${due}. Asked for ${from} days a week \u2014 ask for ${to}, and a schedule you hit beats one you do not.`,
      // The only suggestion someone might resent, so it says the quiet part
      // kindly and gives a reason to act rather than a verdict to accept.
      letGo: 'This one has not stuck, and the smaller versions have been tried. Letting it go frees the slot for something that will.',
    },
    // Advice about the week rather than one habit, shown once above the rest.
    // Not `week`: that is already the name of the period tab.
    weekAdvice: {
      label: 'Your week',
      crowdedDay: (weekday: string, count: number) =>
        `${weekday} carry ${count} habits and come off worst. Move one to a lighter day.`,
      restDay:
        'Something is due every day of the week, and it is beginning to show. Leave one day clear on purpose.',
    },
    // Four treatments nobody can guess at. Said in full rather than in the
    // shortest words that fit: a key that needs decoding is not a key.
    legend: {
      done: 'Done that day',
      missed: 'Due, and missed',
      future: 'Still to come',
      notDue: 'Not scheduled',
    },
    title: 'Progress',

    // --- the overview -------------------------------------------------------
    eachHabit: 'Each habit',
    weakestFirst: 'Weakest first',
    /** Above the point where naming every habit stops fitting. */
    allOf: (count: number) => `All ${count}`,
    lowToHigh: 'Low \u2192 high',
    spread: (weak: number, strong: number) =>
      `${weak} under a quarter \u00b7 ${strong} over half`,
    slipping: (count: number) =>
      count === 1 ? 'The one slipping' : `The ${count} slipping`,
    seeAll: (count: number) => `See all ${count}`,
    allFine: 'Nothing is slipping. The rest is above.',
    openStats: (name: string) => `${name}, see its data`,

    // --- the streak sections ------------------------------------------------
    // The screen is ordered by what is at stake rather than by period, because
    // a percentage has no stakes and a run you can still save does.
    atRisk: 'One miss',
    /** Said kindly and with the way out, because the streak is not gone yet. */
    atRiskBody: (days: number) =>
      days === 1
        ? 'A day, then a miss. Do it today and it carries on.'
        : `${days} days, then a miss. Do it today and it carries on.`,
    running: 'Running',
    /** Habits with nothing going. Not a telling-off — an offer. */
    cold: 'Start again',
    coldBody: 'Two missed in a row ends a run. Today starts the next one.',
    longestRun: 'Longest run',
    dayUnit: (days: number) => (days === 1 ? 'day' : 'days'),
    /** e.g. "Inbox zero, every weekday since the 8th" is too clever; say it plainly. */
    longestRunOn: (habit: string) => `On ${habit}`,
    overTime: 'Over time',
    lastDays: (days: number) => `Last ${days} days`,
    nothingRunning: 'Nothing running yet. One check-in starts a run.',

    /** First, and where the tab opens: how you are doing, not how a stretch went. */
    overall: 'Overall',
    day: 'Day',
    week: 'Week',
    month: 'Month',
    today: 'Today',
    thisWeek: 'This week',
    thisMonth: 'This month',
    earlier: 'Earlier',
    later: 'Later',
    doneOf: (done: number, due: number) => `${done} of ${due} due`,
    covering: (from: string, to: string) => `${from} \u2013 ${to}`,
    noneDue: 'Nothing was due yet in this window.',
    empty: 'Once you have checked a habit in, this fills up.',
    run: 'Run',
    best: 'Best',
    rate: 'Done',
    notDue: 'Grey days were never due.',
    nothingHere: 'Nothing was due in this period.',
    notYet: 'Not due yet',
    resetTitle: 'Reset your history',
    resetBody:
      'Deletes every check-in you have ever made. Your habits, routine and crews stay. There is no undo.',
    reset: 'Reset history',
    resetConfirm: 'Yes, delete every check-in',
    cancel: 'Cancel',
    storage:
      'Your habits and check-ins live in your Tsumiki account, not on this phone. Deleting the app signs you out; everything comes back when you sign in again.',
  },

  focus: {
    open: 'Focus on this',
    back: 'My Day',
    label: 'FOCUS',
    step: (n: number, of: number) => `Step ${n} of ${of}`,
    tapWhenDone: 'Tap when it’s done',
    allSteps: 'All steps',
    hideSteps: 'Hide steps',
    left: (time: string) => `${time} left`,
    finish: 'Finish',
    pause: 'Pause',
    resume: 'Resume',
    plusFive: '+5 min',
    howsItGoing: 'How’s it going?',
    timeUp: 'Your planned time is up.',
    backToDay: 'Back to My Day',
    preview: 'Preview',
    rising: 'Water rises',
    draining: 'Water drains',
    jump: 'Jump to end',
  },
  myDay: {
    title: 'My Day',
    ring: (done: number, total: number) => `${done} of ${total}`,
    ringLabel: (done: number, total: number) => `${done} of ${total} habits done`,
    addTodo: 'Add a to-do',
    editRoutine: 'Edit routine',
    habitCount: (count: number) => `${count} habit${count === 1 ? '' : 's'}`,
    // Only the kinds you actually have. The parts have to add up to the habit
    // count above them \u2014 they used to leave out "anytime" entirely, so a day
    // with one read "12 habits \u00b7 1 stacked \u00b7 10 timed" and invited you to go
    // looking for the twelfth.
    breakdown: (stacked: number, timed: number, anytime: number) =>
      [
        stacked > 0 && `${stacked} stacked`,
        timed > 0 && `${timed} timed`,
        anytime > 0 && `${anytime} anytime`,
      ]
        .filter(Boolean)
        .join(' \u00b7 '),
    now: 'Now',
    anytime: 'Anytime today',
    freeHours: (hours: number) => `${hours} free hour${hours === 1 ? '' : 's'}`,
    showDone: (count: number) => `Show ${count} done`,
    showLess: 'Show less',
    unfoldStack: (count: number, label: string) =>
      `Show ${count} finished habit${count === 1 ? '' : 's'} under ${label}`,
    foldStack: (label: string) => `Hide the finished habits under ${label}`,
    addHabit: 'Add a habit',
    newHabit: 'New habit',
    solo: 'Solo',
    everyDay: 'every day',
    empty: 'Set your routine first and the day will fill in around it.',
    dragHint: 'Hold a habit to move it to another moment.',
    dropAnytime: 'Drop here for anytime',
    moveTip: 'Tap to finish. Tap \u2026 to edit. Hold to move.',
    today: 'Today',
    anytimePanel: 'Anytime',
    noSetTime: 'no set time',
    daysInARow: (n: number) => `${n} days in a row`,
    emptyHidden: (n: number) => `${n} empty hour${n === 1 ? '' : 's'} hidden`,
    emptyShown: (n: number) => `${n} empty hour${n === 1 ? '' : 's'}`,
    expand: 'Expand',
    collapse: 'Collapse',
    dropTo: (where: string) => `Drop to do ${where}`,
    nowAt: (time: string) => `NOW ${time}`,
    freeTime: (length: string) => `${length} free`,
    kinds: { anchor: 'Anchor', todo: 'To-do', habit: 'Habit', calendar: 'Calendar' },
    dropOnMoment: (label: string) => `after ${label.toLowerCase()}`,
    dropAtHour: (hour: string) => `at ${hour}`,
    moveFailed: 'Could not move it. Try again.',
    edit: {
      habit: 'habit',
      todo: 'to-do',
      when: 'What time',
      howLong: 'How long',
      noLength: 'None',
      customLength: 'Custom',
      moreTime: (unit: string) => `More ${unit}`,
      lessTime: (unit: string) => `Fewer ${unit}`,
      hours: 'hours',
      minutes: 'minutes',
      days: 'Days',
      colour: 'Colour',
      text: 'To-do',
      stacked: 'Stacked on it',
      after: (label: string) => `After ${label}`,
      at: (time: string) => `At ${time}`,
      anytime: 'Anytime',
      done: 'Done',
      more: 'Edit habit ›',
      deleteTodo: 'Delete to-do',
      deleteHabit: 'Delete habit',
      deleteHabitAsk: 'Delete this habit?',
      deleteHabitWhy: 'Its streak goes with it.',
      deleteTodoAsk: 'Delete this to-do?',
      cancel: 'Cancel',
      delete: 'Delete',
      save: 'Save',
      setTime: 'Set a time',
      name: 'Name',
      saveFailed: 'Could not save that. Try again.',
    },
  },

  notifications: {
    statusLabel: 'This phone',
    quietLabel: 'Quiet hours',
    quietHint: 'Nothing arrives between these. A nudge sent inside them waits until they end.',
  },

  feedback: {
    // Was "Tell us what is wrong." — three lines of display face shouting at
    // somebody already annoyed enough to be filing a complaint. Same voice,
    // less volume, and it no longer assumes the only reason to write in is that
    // something broke.
    title: 'What is\non your mind?',
    blurb:
      'Something broken, something confusing, something missing. It goes straight to the person who makes this.',
    label: 'Your message',
    placeholder: 'What happened, and what did you expect instead?',
    replyWanted: 'I would like a reply',
    // Said out loud because the alternative is somebody wondering for a week
    // whether anyone read it.
    replyHint: 'We will use the email you signed in with. Leave it off and nobody writes back.',
    send: 'Send it',
    sending: 'Sending\u2026',
    sentTitle: 'Got it.',
    sentBody: 'Thank you \u2014 genuinely. Every one of these gets read.',
    done: 'Back to the app',
    empty: 'Write something first.',
    signedOut: 'You need to be signed in to send this.',
    failed: 'Could not send that. Try again in a moment.',
    counter: (left: number) => `${left} left`,
  },

  account: {
    title: 'Account',
    emailLabel: 'Email address',
    emailCurrent: (email: string) => `Signed in as ${email}`,
    save: 'Save',
    changeEmail: 'Change email',
    newEmail: 'New email address',
    emailSent: (email: string) =>
      `Check ${email} and confirm. Until you do, keep signing in with the old address.`,
    badEmail: 'That does not look like an email address.',
    emailFailed: 'Could not change that email.',
    changePassword: 'Change password',
    setPassword: 'Set a password',
    // Two different jobs behind one button: somebody who signed in with Apple
    // or a code has no password at all, and telling them to "change" one they
    // never had is how a person decides the app is broken.
    passwordHintNone: 'You sign in with a code or with Apple. A password gives you a second way in.',
    passwordHintSome: 'Used when you sign in with an email and password.',
    newPassword: 'New password',
    newPasswordPlaceholder: 'At least 8 characters',
    passwordSaved: 'Password saved.',
    passwordTooShort: 'Passwords need at least 8 characters.',
    passwordFailed: 'Could not save that password.',
    productEmail: 'Product email',
    productEmailToggle: 'Send me app news',
    productEmailHint:
      'The occasional note about what is new. Not often, never sold on, and you can turn it off here any time.',
    // Separated on purpose. Somebody turning the first one off still needs the
    // second, and not saying so reads as a trick.
    productEmailFailed: 'Could not save that. Try again.',
    // Shown rather than leaving a dead switch somebody taps at twice.
    productEmailLoading: 'Loading your settings\u2026',
    productEmailAlways: 'Sign-in codes and anything about your account are sent either way.',
    feedbackLabel: 'Feedback',
    feedbackHint: 'Tell us what is broken or missing.',
    sendFeedback: 'Send feedback',
  },

  reset: {
    title: 'Reset your\npassword.',
    blurb: 'We will email you a code. It lasts an hour.',
    emailLabel: 'Email address',
    send: 'Email me a code',
    sending: 'Sending\u2026',
    // Deliberately the same words whether or not the address exists. Saying
    // "no account with that email" tells anyone who asks which addresses are
    // registered here.
    sent: (email: string) =>
      `If ${email} has an account, a code is on its way. It lasts an hour.`,
    step1Label: 'Your email',
    step2Label: 'The code, and a new password',
    codeLabel: 'Code from the email',
    codePlaceholder: '000000',
    newPassword: 'New password',
    newPasswordPlaceholder: 'At least 8 characters',
    // Said on the first screen rather than discovered on the second, so nobody
    // starts this on a phone with the inbox on a different device.
    needInbox: 'You will need the inbox open — the code only arrives by email.',
    save: 'Save and sign in',
    saving: 'Saving\u2026',
    failed: 'That code did not work. It may have expired.',
    back: 'Back to sign in',
  },

  you: {
    profile: 'You',
    progressTitle: 'Progress \u00b7 last 30 days',
    progressRate: (pct: number) => `${pct}% of habits done`,
    seeProgress: 'See all progress \u203a',
    // The headings over each run of rows. Short, because they name a group
    // rather than explain it — the rows do that themselves.
    groupAccount: 'Your account',
    groupApp: 'App',
    groupLegal: 'Legal',
    terms: 'Terms of use',
    privacy: 'Privacy policy',
    // The answer on a row, not a sentence. "On" beats "Reminders and nudges
    // are on for this phone" when it has to fit beside its own label.
    rowOn: 'On',
    rowOff: 'Off',
    editProfile: 'Edit',
    editProfileLabel: 'Edit your name, face and colour',
    doneEditing: 'Done',
    cancelEditing: 'Cancel',
    memberSince: (date: string) => `Here since ${date}`,
    statCheckins: 'Check-ins',
    statDays: 'Days shown up',
    statBestRun: 'Best run',
    statBestRunUnit: (days: number) => (days === 1 ? 'day' : 'days'),
    noStatsYet: 'Your first check-in starts the count.',
    appearance: 'Appearance',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    themeHint: 'System follows your phone\u2019s setting.',
    subscription: 'Subscription',
    seePlans: 'See plans',
    // Said plainly rather than hidden, because somebody grandfathered is being
    // asked to pay for something they already have for nothing.
    seePlansHint: 'Everything you have now stays yours. This is for when you want to back it.',
    notifications: 'Notifications',
    on: 'Reminders and nudges are on for this phone.',
    simulator: 'Push needs a real phone; the simulator cannot receive it.',
    denied: 'Notifications are turned off. Turn them on in Settings to get reminders.',
    noProjectId:
      'Push needs an Expo project id. Run `npx eas init` once, then rebuild the app.',
    failed: 'Could not register this phone for push.',
    expoGo:
      'Expo Go cannot receive push at all \u2014 this needs a development build.',
    enable: 'Turn on notifications',
    turnOff: 'Stop notifications on this phone',
    quietHours: (start: string, end: string) => `Quiet hours ${start} to ${end}`,
    timezone: (zone: string) => `Times follow ${zone}`,
  },

  brainDump: {
    title: 'Brain dump',
    close: 'Close',
    consentTitle: 'Before you talk.',
    consentBody:
      'Brain dump sends what you say or type to Anthropic, the makers of Claude, to sort it into your day, along with the names of your habits, moments and folders. We keep your words with the notes it writes, so you can read them back. Nothing is added until you tap Add.',
    agree: 'Agree',
    notNow: 'Not now',
    prompt: 'Empty your head.',
    talk: 'Tap to talk',
    done: 'Tap when you\u2019re done',
    typeInstead: 'Type instead',
    typePlaceholder: 'Everything on your mind…',
    sort: 'Sort it',
    sorting: 'Sorting…',
    tryAgain: 'Try again',
    failed: "Couldn't sort that. Your words are still here.",
    cap: "That's 30 brain dumps today. More tomorrow — your words are still here.",
    notPro: 'Brain dump is part of Pro.',
    seePro: 'See Pro',
    sorted: (n: number) => `Sorted · ${n} ${n === 1 ? 'thing' : 'things'}`,
    heard: 'What I heard.',
    timeline: '📅 Timeline',
    todos: '☑️ To-dos',
    notes: '📝 Notes',
    habits: '🌱 Habit idea · tick to add',
    newFolder: 'new folder',
    after: (moment: string) => `after ${moment}`,
    today: 'Today',
    setTime: 'Set a time',
    time: 'Time',
    nothing: 'Nothing to add',
    nothingBody: "I couldn't find anything to file. Your words are still here.",
    add: (n: number) => `Add ${n}`,
    addFailed: "Couldn't add those. Try again.",
    tick: (title: string) => `Add ${title}`,
    filed: (folders: string[]) =>
      folders.length ? `Added. Notes filed in ${folders.join(', ')}.` : 'Added to your day.',
    fresh: '✦ new',
  },
  notes: {
    title: 'Notes',
    search: 'Search notes',
    inbox: 'Unsorted',
    folders: 'Folders',
    lastOpened: 'Last opened',
    foldersCount: (n: number) => `Folders \u00b7 ${n}`,
    sections: { today: 'Today', yesterday: 'Yesterday', week: 'This week', earlier: 'Earlier' },
    capture: 'Write something\u2026',
    saveTo: 'Save to',
    save: 'Save',
    count: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
    empty: 'Nothing here yet. Write one above.',
    noMatches: 'No notes match that.',
    newNote: 'New note',
    newFolder: 'New folder',
    folderName: 'Folder name',
    rename: 'Rename',
    titlePlaceholder: 'Title',
    bodyPlaceholder: 'Write anything.',
    untitled: 'Untitled',
    edit: 'Edit',
    done: 'Done',
    back: 'Back',
    delete: 'Delete note',
    deleteConfirm: 'Delete this note? It can\u2019t be brought back.',
    cancel: 'Cancel',
    moveTo: 'Folder',
    fromDump: '\u2726 From your brain dump',
    yourWords: 'Your words \u203a',
    yourWordsTitle: 'What you said',
    saveFailed: 'That didn\u2019t save. Check your connection and try again.',
  },
  placeholder: {
    /** Used by the screens that are still scaffolding in build step 1. */
    today: 'The hero card, the done count and the up-next row land here.',
    myDay: 'The timeline: anchors, stacked habits, the NOW line and free-time gaps.',
    crews: 'Group streak, the last 7 days, and a tile per member.',
    you: 'Your routine anchors, quiet hours and notification settings.',
  },
} as const;
