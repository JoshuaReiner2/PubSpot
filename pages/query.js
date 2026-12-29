import { useState, useEffect } from 'react'
import Head from 'next/head'
import Nav from '../components/Nav'
import { useUser } from '@clerk/nextjs'
import styles from '../styles/Query.module.css'

export default function Query() {
  const { user } = useUser()
  const isAdmin = user?.publicMetadata?.role === 'admin'
  const userPlan = user?.publicMetadata?.plan
  const canQuery = isAdmin || userPlan === 'querying' || userPlan === 'pro'

  const [step, setStep] = useState('setup')
  const [proposal, setProposal] = useState(null)
  const [genre, setGenre] = useState('')
  const [audience, setAudience] = useState('')
  const [authorEmail, setAuthorEmail] = useState('')
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sentQueries, setSentQueries] = useState([])
  const [activeAgent, setActiveAgent] = useState(null)
  const [queryLetter, setQueryLetter] = useState('')
  const [editedLetter, setEditedLetter] = useState('')
  const [sending, setSending] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (user?.emailAddresses?.[0]?.emailAddress) {
      setAuthorEmail(user.emailAddresses[0].emailAddress)
    }
    const saved = localStorage.getItem('pubspot_proposal')
    if (saved) {
      try {
        const p = JSON.parse(saved)
        setProposal(p)
        if (p.genre) setGenre(p.genre)
        if (p.audience) setAudience(p.audience)
      } catch(e) {}
    }
  }, [user])

  const handleMatch = async () => {
    if (!canQuery) {
      setError('Querying agents requires a paid plan.
